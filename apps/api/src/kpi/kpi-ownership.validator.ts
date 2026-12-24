import { Injectable } from '@nestjs/common';
import {
  KpiCalculationOutcome,
  KpiOwnershipIntegrityError,
  KpiPeriodType,
  KpiStatusCode,
  KpiTargetType,
} from './kpi.types';

export interface AssignmentTargetValidationRecord {
  id: string;
  organizationId: string;
  kpiDefinitionId: string;
  targetType: KpiTargetType | string;
  targetOrganizationUnitId?: string | null;
  targetTeamId?: string | null;
  targetMemberUserId?: string | null;
  targetTeamLeaderUserId?: string | null;
  effectiveFrom?: Date | string;
  effectiveTo?: Date | string | null;
  kpiDefinitionByKpiDefinitionId?: {
    id: string;
    organizationId: string;
  } | null;
  organizationUnitByTargetOrganizationUnitId?: {
    id: string;
    organizationId: string;
  } | null;
  teamByTargetTeamId?: {
    id: string;
    organizationId: string;
    organizationUnitId?: string;
  } | null;
  userByTargetMemberUserId?: {
    id: string;
    organizationId: string;
  } | null;
  userByTargetTeamLeaderUserId?: {
    id: string;
    organizationId: string;
  } | null;
}

export interface FormulaVariableValidationRecord {
  id: string;
  definitionVersionId: string;
  semanticVariableId: string;
  variableAlias: string;
  isRequired?: boolean;
  semanticVariableBySemanticVariableId?: {
    id: string;
    organizationId: string;
  } | null;
}

export interface DefinitionVersionValidationRecord {
  id: string;
  kpiDefinitionId: string;
  effectiveFrom: Date | string;
  effectiveTo?: Date | string | null;
  kpiDefinitionByKpiDefinitionId?: {
    id: string;
    organizationId: string;
  } | null;
}

export interface TargetValidationRecord {
  id: string;
  assignmentId: string;
  effectiveFrom: Date | string;
  effectiveTo?: Date | string | null;
  kpiAssignmentByAssignmentId?: {
    id: string;
    organizationId: string;
  } | null;
}

export interface ObservationValidationRecord {
  id?: string;
  assignmentId: string;
  definitionVersionId: string;
  targetId: string;
  periodType: KpiPeriodType | string;
  periodStart: Date | string;
  periodEnd: Date | string;
  calculationOutcome?: KpiCalculationOutcome | string;
  configVersion: string;
  kpiAssignmentByAssignmentId?: {
    id: string;
    organizationId: string;
  } | null;
}

export interface StatusValidationRecord {
  id?: string;
  assignmentId: string;
  observationId?: string | null;
  targetId: string;
  periodType: KpiPeriodType | string;
  periodStart: Date | string;
  periodEnd: Date | string;
  status: KpiStatusCode | string;
  configVersion: string;
}

function toTimestamp(value: Date | string, fieldName: string, ruleId: any): number {
  const ts = value instanceof Date ? value.getTime() : new Date(value).getTime();
  if (Number.isNaN(ts)) {
    throw new KpiOwnershipIntegrityError(
      ruleId,
      `Invalid timestamp supplied for "${fieldName}"`
    );
  }
  return ts;
}

/**
 * Half-open [effectiveFrom, effectiveTo) full-period coverage check aligned with F-05 / Issue #46.
 */
function coversEntirePeriod(params: {
  effectiveFrom: Date | string;
  effectiveTo?: Date | string | null;
  periodStart: number;
  periodEnd: number;
  ruleId: any;
}): boolean {
  const effFrom = toTimestamp(params.effectiveFrom, 'effectiveFrom', params.ruleId);
  const effTo =
    params.effectiveTo !== null && params.effectiveTo !== undefined
      ? toTimestamp(params.effectiveTo, 'effectiveTo', params.ruleId)
      : null;

  if (params.periodStart === params.periodEnd) {
    return effFrom <= params.periodStart && (effTo === null || effTo > params.periodStart);
  }
  return effFrom <= params.periodStart && (effTo === null || effTo >= params.periodEnd);
}

/**
 * Transactional service-level ownership and multi-parent coherence validators for Member 03
 * KPI models per `MEMBER_03_OWNERSHIP_APPROVAL_SPEC_v1.0.md` and `NWR-OWN-DEC-002` Section 7.
 *
 * Enforces:
 * - `NWR-OWN-017`: `KPIAssignment` target-shape exclusivity (XOR) and same-Organization target ownership.
 * - `OWN-030`: `KPIFormulaVariable` cross-parent Organization coherence (`SemanticVariable` vs `KPIDefinition`).
 * - `NWR-OWN-018` (`OWN-032`): `KPIObservation` multi-parent coherence (`KPIAssignment`, `KPIDefinitionVersion`, `KPITarget`, period).
 * - `OWN-033`: `KPIStatus` multi-parent coherence with explicit support for both `observationId = NULL` and populated `observationId`.
 * - `NWR-OWN-019`: `KPIBreach.targetId === KPIObservation.targetId` equality and append-only immutability.
 */
@Injectable()
export class KpiOwnershipValidator {
  private async lookupOrgScopedEntity(
    delegate: any,
    id: string,
    expectedOrganizationId: string
  ): Promise<{ id: string; organizationId: string } | null | 'DELEGATE_UNAVAILABLE'> {
    if (!delegate) {
      return 'DELEGATE_UNAVAILABLE';
    }
    if (typeof delegate.findFirst === 'function') {
      const found = await delegate.findFirst({
        where: { id, organizationId: expectedOrganizationId },
      });
      return found ?? null;
    }
    if (typeof delegate.findUnique === 'function') {
      const found = await delegate.findUnique({ where: { id } });
      return found ?? null;
    }
    return 'DELEGATE_UNAVAILABLE';
  }

  /**
   * NWR-OWN-017: Validates `KPIAssignment` target-shape exclusivity and Organization ownership.
   * - `ORGANIZATION`: all 4 optional target FKs (`targetOrganizationUnitId`, `targetTeamId`,
   *   `targetMemberUserId`, `targetTeamLeaderUserId`) must be `NULL`.
   * - `ORG_UNIT` | `TEAM` | `MEMBER` | `TEAM_LEADER`: ONLY the matching target FK is populated
   *   (the other 3 must be `NULL`), and the referenced entity must belong to `assignment.organizationId`.
   * - Also rejects cross-organization `KPIDefinition` bindings and cross-organization assignment reassignment.
   */
  public async validateAssignmentTargetShapeAndOwnership(params: {
    assignment: AssignmentTargetValidationRecord;
    expectedOrganizationId: string;
    previousAssignment?: { id: string; organizationId: string } | null;
    db?: any;
  }): Promise<void> {
    const { assignment, expectedOrganizationId, previousAssignment, db } = params;

    if (!assignment || !assignment.organizationId) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-017',
        'KPIAssignment must carry a valid organizationId'
      );
    }

    if (assignment.organizationId !== expectedOrganizationId) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-017',
        `KPIAssignment "${assignment.id}" organization "${assignment.organizationId}" does not match expected organization "${expectedOrganizationId}"`
      );
    }

    if (
      previousAssignment &&
      previousAssignment.organizationId !== assignment.organizationId
    ) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-017',
        `KPIAssignment "${assignment.id}" cannot be reassigned across organizations ("${previousAssignment.organizationId}" -> "${assignment.organizationId}")`
      );
    }

    if (
      assignment.effectiveFrom !== undefined &&
      assignment.effectiveTo !== null &&
      assignment.effectiveTo !== undefined
    ) {
      const effFrom = toTimestamp(
        assignment.effectiveFrom,
        'assignment.effectiveFrom',
        'NWR-OWN-017'
      );
      const effTo = toTimestamp(
        assignment.effectiveTo,
        'assignment.effectiveTo',
        'NWR-OWN-017'
      );
      if (effFrom >= effTo) {
        throw new KpiOwnershipIntegrityError(
          'NWR-OWN-017',
          `KPIAssignment "${assignment.id}" must satisfy effectiveFrom < effectiveTo when effectiveTo is non-null`
        );
      }
    }

    // Validate KPIDefinition belongs to the same Organization when included or queryable
    if (assignment.kpiDefinitionByKpiDefinitionId !== undefined) {
      const def = assignment.kpiDefinitionByKpiDefinitionId;
      if (
        !def ||
        def.id !== assignment.kpiDefinitionId ||
        def.organizationId !== expectedOrganizationId
      ) {
        throw new KpiOwnershipIntegrityError(
          'NWR-OWN-017',
          `KPIAssignment "${assignment.id}" references KPIDefinition "${assignment.kpiDefinitionId}" outside organization "${expectedOrganizationId}"`
        );
      }
    } else {
      const lookedUpDef = await this.lookupOrgScopedEntity(
        db?.kPIDefinition,
        assignment.kpiDefinitionId,
        expectedOrganizationId
      );
      if (
        lookedUpDef !== 'DELEGATE_UNAVAILABLE' &&
        (!lookedUpDef ||
          lookedUpDef.id !== assignment.kpiDefinitionId ||
          lookedUpDef.organizationId !== expectedOrganizationId)
      ) {
        throw new KpiOwnershipIntegrityError(
          'NWR-OWN-017',
          `KPIAssignment "${assignment.id}" references KPIDefinition "${assignment.kpiDefinitionId}" outside organization "${expectedOrganizationId}"`
        );
      }
    }

    const ouId = assignment.targetOrganizationUnitId ?? null;
    const teamId = assignment.targetTeamId ?? null;
    const memberUserId = assignment.targetMemberUserId ?? null;
    const leaderUserId = assignment.targetTeamLeaderUserId ?? null;

    const hasValue = (val: string | null): val is string =>
      typeof val === 'string' && val.trim().length > 0;

    const populatedTargets = [
      hasValue(ouId) ? 'targetOrganizationUnitId' : null,
      hasValue(teamId) ? 'targetTeamId' : null,
      hasValue(memberUserId) ? 'targetMemberUserId' : null,
      hasValue(leaderUserId) ? 'targetTeamLeaderUserId' : null,
    ].filter((name): name is string => name !== null);

    switch (assignment.targetType) {
      case KpiTargetType.ORGANIZATION: {
        if (
          ouId !== null ||
          teamId !== null ||
          memberUserId !== null ||
          leaderUserId !== null
        ) {
          throw new KpiOwnershipIntegrityError(
            'NWR-OWN-017',
            `KPIAssignment "${assignment.id}" with targetType=ORGANIZATION must have all 4 optional target FKs set to NULL (found non-null: ${populatedTargets.join(', ') || 'empty-string FK'})`
          );
        }
        return;
      }

      case KpiTargetType.ORG_UNIT: {
        if (
          !hasValue(ouId) ||
          teamId !== null ||
          memberUserId !== null ||
          leaderUserId !== null
        ) {
          throw new KpiOwnershipIntegrityError(
            'NWR-OWN-017',
            `KPIAssignment "${assignment.id}" with targetType=ORG_UNIT must populate ONLY targetOrganizationUnitId (populated: [${populatedTargets.join(', ')}])`
          );
        }
        await this.assertTargetEntityOrganization({
          assignmentId: assignment.id,
          targetLabel: 'OrganizationUnit',
          targetId: ouId,
          expectedOrganizationId,
          includedEntity: assignment.organizationUnitByTargetOrganizationUnitId,
          delegate: db?.organizationUnit,
        });
        return;
      }

      case KpiTargetType.TEAM: {
        if (
          !hasValue(teamId) ||
          ouId !== null ||
          memberUserId !== null ||
          leaderUserId !== null
        ) {
          throw new KpiOwnershipIntegrityError(
            'NWR-OWN-017',
            `KPIAssignment "${assignment.id}" with targetType=TEAM must populate ONLY targetTeamId (populated: [${populatedTargets.join(', ')}])`
          );
        }
        await this.assertTargetEntityOrganization({
          assignmentId: assignment.id,
          targetLabel: 'Team',
          targetId: teamId,
          expectedOrganizationId,
          includedEntity: assignment.teamByTargetTeamId,
          delegate: db?.team,
        });
        return;
      }

      case KpiTargetType.MEMBER: {
        if (
          !hasValue(memberUserId) ||
          ouId !== null ||
          teamId !== null ||
          leaderUserId !== null
        ) {
          throw new KpiOwnershipIntegrityError(
            'NWR-OWN-017',
            `KPIAssignment "${assignment.id}" with targetType=MEMBER must populate ONLY targetMemberUserId (populated: [${populatedTargets.join(', ')}])`
          );
        }
        await this.assertTargetEntityOrganization({
          assignmentId: assignment.id,
          targetLabel: 'Member User',
          targetId: memberUserId,
          expectedOrganizationId,
          includedEntity: assignment.userByTargetMemberUserId,
          delegate: db?.user,
        });
        return;
      }

      case KpiTargetType.TEAM_LEADER: {
        if (
          !hasValue(leaderUserId) ||
          ouId !== null ||
          teamId !== null ||
          memberUserId !== null
        ) {
          throw new KpiOwnershipIntegrityError(
            'NWR-OWN-017',
            `KPIAssignment "${assignment.id}" with targetType=TEAM_LEADER must populate ONLY targetTeamLeaderUserId (populated: [${populatedTargets.join(', ')}])`
          );
        }
        await this.assertTargetEntityOrganization({
          assignmentId: assignment.id,
          targetLabel: 'Team Leader User',
          targetId: leaderUserId,
          expectedOrganizationId,
          includedEntity: assignment.userByTargetTeamLeaderUserId,
          delegate: db?.user,
        });
        return;
      }

      default:
        throw new KpiOwnershipIntegrityError(
          'NWR-OWN-017',
          `KPIAssignment "${assignment.id}" has unsupported targetType "${String(assignment.targetType)}"`
        );
    }
  }

  private async assertTargetEntityOrganization(params: {
    assignmentId: string;
    targetLabel: string;
    targetId: string;
    expectedOrganizationId: string;
    includedEntity?: { id: string; organizationId: string } | null;
    delegate?: any;
  }): Promise<void> {
    const {
      assignmentId,
      targetLabel,
      targetId,
      expectedOrganizationId,
      includedEntity,
      delegate,
    } = params;

    if (includedEntity !== undefined) {
      if (
        !includedEntity ||
        includedEntity.id !== targetId ||
        includedEntity.organizationId !== expectedOrganizationId
      ) {
        throw new KpiOwnershipIntegrityError(
          'NWR-OWN-017',
          `KPIAssignment "${assignmentId}" target ${targetLabel} "${targetId}" does not belong to organization "${expectedOrganizationId}"`
        );
      }
      return;
    }

    const lookedUp = await this.lookupOrgScopedEntity(
      delegate,
      targetId,
      expectedOrganizationId
    );
    if (
      lookedUp !== 'DELEGATE_UNAVAILABLE' &&
      (!lookedUp ||
        lookedUp.id !== targetId ||
        lookedUp.organizationId !== expectedOrganizationId)
    ) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-017',
        `KPIAssignment "${assignmentId}" target ${targetLabel} "${targetId}" does not belong to organization "${expectedOrganizationId}"`
      );
    }
  }

  /**
   * OWN-030: Validates `KPIFormulaVariable` cross-parent Organization coherence.
   * Every `KPIFormulaVariable.semanticVariableId -> SemanticVariable.organizationId` must equal
   * the Organization resolved through `definitionVersionId -> KPIDefinitionVersion -> KPIDefinition.organizationId`.
   */
  public async validateFormulaVariablesOrganizationCoherence(params: {
    definitionVersion: DefinitionVersionValidationRecord;
    formulaVariables: readonly FormulaVariableValidationRecord[];
    expectedOrganizationId: string;
    kpiDefinition?: { id: string; organizationId: string } | null;
    db?: any;
  }): Promise<void> {
    const {
      definitionVersion,
      formulaVariables,
      expectedOrganizationId,
      kpiDefinition,
      db,
    } = params;

    let resolvedDefOrgId = expectedOrganizationId;
    const defCandidate =
      definitionVersion.kpiDefinitionByKpiDefinitionId !== undefined
        ? definitionVersion.kpiDefinitionByKpiDefinitionId
        : kpiDefinition;

    if (defCandidate !== undefined) {
      if (
        !defCandidate ||
        defCandidate.id !== definitionVersion.kpiDefinitionId ||
        defCandidate.organizationId !== expectedOrganizationId
      ) {
        throw new KpiOwnershipIntegrityError(
          'OWN-030',
          `KPIDefinitionVersion "${definitionVersion.id}" resolves to KPIDefinition "${definitionVersion.kpiDefinitionId}" outside organization "${expectedOrganizationId}"`
        );
      }
      resolvedDefOrgId = defCandidate.organizationId;
    } else {
      const lookedUpDef = await this.lookupOrgScopedEntity(
        db?.kPIDefinition,
        definitionVersion.kpiDefinitionId,
        expectedOrganizationId
      );
      if (
        lookedUpDef !== 'DELEGATE_UNAVAILABLE' &&
        (!lookedUpDef ||
          lookedUpDef.id !== definitionVersion.kpiDefinitionId ||
          lookedUpDef.organizationId !== expectedOrganizationId)
      ) {
        throw new KpiOwnershipIntegrityError(
          'OWN-030',
          `KPIDefinitionVersion "${definitionVersion.id}" resolves to KPIDefinition "${definitionVersion.kpiDefinitionId}" outside organization "${expectedOrganizationId}"`
        );
      }
    }

    for (const fv of formulaVariables) {
      if (fv.definitionVersionId !== definitionVersion.id) {
        throw new KpiOwnershipIntegrityError(
          'OWN-030',
          `KPIFormulaVariable "${fv.id}" (${fv.variableAlias}) references definitionVersionId "${fv.definitionVersionId}" instead of "${definitionVersion.id}"`
        );
      }

      if (fv.semanticVariableBySemanticVariableId !== undefined) {
        const sv = fv.semanticVariableBySemanticVariableId;
        if (
          !sv ||
          sv.id !== fv.semanticVariableId ||
          sv.organizationId !== resolvedDefOrgId
        ) {
          throw new KpiOwnershipIntegrityError(
            'OWN-030',
            `KPIFormulaVariable "${fv.id}" (${fv.variableAlias}) binds cross-organization or missing SemanticVariable "${fv.semanticVariableId}" (expected organization "${resolvedDefOrgId}", got "${sv?.organizationId ?? 'NULL'}")`
          );
        }
        continue;
      }

      const lookedUpSv = await this.lookupOrgScopedEntity(
        db?.semanticVariable,
        fv.semanticVariableId,
        resolvedDefOrgId
      );
      if (
        lookedUpSv !== 'DELEGATE_UNAVAILABLE' &&
        (!lookedUpSv ||
          lookedUpSv.id !== fv.semanticVariableId ||
          lookedUpSv.organizationId !== resolvedDefOrgId)
      ) {
        throw new KpiOwnershipIntegrityError(
          'OWN-030',
          `KPIFormulaVariable "${fv.id}" (${fv.variableAlias}) binds cross-organization or missing SemanticVariable "${fv.semanticVariableId}" outside organization "${resolvedDefOrgId}"`
        );
      }
    }
  }

  /**
   * NWR-OWN-018 (OWN-032): Validates multi-parent `KPIObservation` coherence before persistence.
   * Verifies:
   * - `KPIAssignment` belongs to `expectedOrganizationId` and matches `observation.assignmentId`;
   * - `KPIDefinitionVersion.kpiDefinitionId === KPIAssignment.kpiDefinitionId` (same Organization) and covers the period;
   * - `KPITarget.assignmentId === KPIAssignment.id` (same Organization) and covers the period;
   * - `periodStart <= periodEnd` and deterministic `configVersion` metadata is preserved;
   * - immutable parent/period identity on update/re-check (`existingObservation`).
   */
  public async validateObservationMultiParentCoherence(params: {
    observationCandidate: ObservationValidationRecord;
    assignment: AssignmentTargetValidationRecord;
    definitionVersion: DefinitionVersionValidationRecord;
    target: TargetValidationRecord;
    expectedOrganizationId: string;
    existingObservation?: ObservationValidationRecord | null;
    db?: any;
  }): Promise<void> {
    const {
      observationCandidate,
      assignment,
      definitionVersion,
      target,
      expectedOrganizationId,
      existingObservation,
      db,
    } = params;

    if (assignment.organizationId !== expectedOrganizationId) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-018',
        `[OWN-032] KPIObservation parent KPIAssignment "${assignment.id}" belongs to organization "${assignment.organizationId}", expected "${expectedOrganizationId}"`
      );
    }

    if (observationCandidate.assignmentId !== assignment.id) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-018',
        `[OWN-032] KPIObservation assignmentId "${observationCandidate.assignmentId}" does not match KPIAssignment "${assignment.id}"`
      );
    }

    if (observationCandidate.definitionVersionId !== definitionVersion.id) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-018',
        `[OWN-032] KPIObservation definitionVersionId "${observationCandidate.definitionVersionId}" does not match KPIDefinitionVersion "${definitionVersion.id}"`
      );
    }

    if (definitionVersion.kpiDefinitionId !== assignment.kpiDefinitionId) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-018',
        `[OWN-032] KPIDefinitionVersion "${definitionVersion.id}" belongs to KPIDefinition "${definitionVersion.kpiDefinitionId}", which does not match KPIAssignment "${assignment.id}" kpiDefinitionId "${assignment.kpiDefinitionId}"`
      );
    }

    if (definitionVersion.kpiDefinitionByKpiDefinitionId !== undefined) {
      const def = definitionVersion.kpiDefinitionByKpiDefinitionId;
      if (
        !def ||
        def.id !== assignment.kpiDefinitionId ||
        def.organizationId !== expectedOrganizationId
      ) {
        throw new KpiOwnershipIntegrityError(
          'NWR-OWN-018',
          `[OWN-032] KPIDefinitionVersion "${definitionVersion.id}" resolves to an organization outside "${expectedOrganizationId}"`
        );
      }
    } else {
      const lookedUpDef = await this.lookupOrgScopedEntity(
        db?.kPIDefinition,
        definitionVersion.kpiDefinitionId,
        expectedOrganizationId
      );
      if (
        lookedUpDef !== 'DELEGATE_UNAVAILABLE' &&
        (!lookedUpDef || lookedUpDef.organizationId !== expectedOrganizationId)
      ) {
        throw new KpiOwnershipIntegrityError(
          'NWR-OWN-018',
          `[OWN-032] KPIDefinitionVersion "${definitionVersion.id}" resolves to an organization outside "${expectedOrganizationId}"`
        );
      }
    }

    if (observationCandidate.targetId !== target.id) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-018',
        `[OWN-032] KPIObservation targetId "${observationCandidate.targetId}" does not match KPITarget "${target.id}"`
      );
    }

    if (target.assignmentId !== assignment.id) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-018',
        `[OWN-032] KPITarget "${target.id}" belongs to assignment "${target.assignmentId}", not KPIObservation assignment "${assignment.id}"`
      );
    }

    if (
      target.kpiAssignmentByAssignmentId &&
      target.kpiAssignmentByAssignmentId.organizationId !== expectedOrganizationId
    ) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-018',
        `[OWN-032] KPITarget "${target.id}" resolves to organization "${target.kpiAssignmentByAssignmentId.organizationId}", expected "${expectedOrganizationId}"`
      );
    }

    const pStart = toTimestamp(
      observationCandidate.periodStart,
      'observation.periodStart',
      'NWR-OWN-018'
    );
    const pEnd = toTimestamp(
      observationCandidate.periodEnd,
      'observation.periodEnd',
      'NWR-OWN-018'
    );

    if (pStart > pEnd) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-018',
        `[OWN-032] KPIObservation periodStart (${new Date(pStart).toISOString()}) must be <= periodEnd (${new Date(pEnd).toISOString()})`
      );
    }

    if (
      !coversEntirePeriod({
        effectiveFrom: definitionVersion.effectiveFrom,
        effectiveTo: definitionVersion.effectiveTo,
        periodStart: pStart,
        periodEnd: pEnd,
        ruleId: 'NWR-OWN-018',
      })
    ) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-018',
        `[OWN-032] KPIDefinitionVersion "${definitionVersion.id}" does not cover KPIObservation period [${new Date(pStart).toISOString()} - ${new Date(pEnd).toISOString()}]`
      );
    }

    if (
      !coversEntirePeriod({
        effectiveFrom: target.effectiveFrom,
        effectiveTo: target.effectiveTo,
        periodStart: pStart,
        periodEnd: pEnd,
        ruleId: 'NWR-OWN-018',
      })
    ) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-018',
        `[OWN-032] KPITarget "${target.id}" does not cover KPIObservation period [${new Date(pStart).toISOString()} - ${new Date(pEnd).toISOString()}]`
      );
    }

    if (
      typeof observationCandidate.configVersion !== 'string' ||
      observationCandidate.configVersion.trim().length === 0
    ) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-018',
        '[OWN-032] KPIObservation must preserve non-empty deterministic configVersion metadata'
      );
    }

    if (existingObservation) {
      const existingStart = toTimestamp(
        existingObservation.periodStart,
        'existingObservation.periodStart',
        'NWR-OWN-018'
      );
      const existingEnd = toTimestamp(
        existingObservation.periodEnd,
        'existingObservation.periodEnd',
        'NWR-OWN-018'
      );
      if (
        existingObservation.assignmentId !== observationCandidate.assignmentId ||
        existingObservation.definitionVersionId !==
          observationCandidate.definitionVersionId ||
        existingObservation.targetId !== observationCandidate.targetId ||
        existingObservation.periodType !== observationCandidate.periodType ||
        existingStart !== pStart ||
        existingEnd !== pEnd
      ) {
        throw new KpiOwnershipIntegrityError(
          'NWR-OWN-018',
          `[OWN-032] Existing KPIObservation "${existingObservation.id ?? 'unknown'}" cannot be reassigned across parents or evaluation periods`
        );
      }
    }
  }

  /**
   * OWN-033: Validates `KPIStatus` multi-parent coherence and nullable `observationId`.
   * - Verifies `KPIAssignment` and `KPITarget` belong to `expectedOrganizationId` and `target` covers the status period.
   * - When `observationId` is `NULL` (e.g., `NO_DATA` / `STALE` / `PROCESSING_ERROR` without a linked observation row),
   *   succeeds once `assignment`, `target`, and period coherence are verified.
   * - When `observationId` is populated, verifies the referenced `KPIObservation` exists and matches
   *   `assignmentId`, `targetId`, `periodType`, `periodStart`, `periodEnd`, and `Organization`.
   */
  public async validateStatusMultiParentCoherence(params: {
    statusCandidate: StatusValidationRecord;
    assignment: AssignmentTargetValidationRecord;
    target: TargetValidationRecord;
    expectedOrganizationId: string;
    observation?: ObservationValidationRecord | null;
    existingStatus?: { id?: string; assignmentId: string } | null;
    db?: any;
  }): Promise<void> {
    const {
      statusCandidate,
      assignment,
      target,
      expectedOrganizationId,
      observation,
      existingStatus,
      db,
    } = params;

    if (assignment.organizationId !== expectedOrganizationId) {
      throw new KpiOwnershipIntegrityError(
        'OWN-033',
        `KPIStatus parent KPIAssignment "${assignment.id}" belongs to organization "${assignment.organizationId}", expected "${expectedOrganizationId}"`
      );
    }

    if (statusCandidate.assignmentId !== assignment.id) {
      throw new KpiOwnershipIntegrityError(
        'OWN-033',
        `KPIStatus assignmentId "${statusCandidate.assignmentId}" does not match KPIAssignment "${assignment.id}"`
      );
    }

    if (existingStatus && existingStatus.assignmentId !== statusCandidate.assignmentId) {
      throw new KpiOwnershipIntegrityError(
        'OWN-033',
        `KPIStatus "${existingStatus.id ?? 'unknown'}" cannot be reassigned from assignment "${existingStatus.assignmentId}" to "${statusCandidate.assignmentId}"`
      );
    }

    if (statusCandidate.targetId !== target.id) {
      throw new KpiOwnershipIntegrityError(
        'OWN-033',
        `KPIStatus targetId "${statusCandidate.targetId}" does not match KPITarget "${target.id}"`
      );
    }

    if (target.assignmentId !== assignment.id) {
      throw new KpiOwnershipIntegrityError(
        'OWN-033',
        `KPITarget "${target.id}" belongs to assignment "${target.assignmentId}", not KPIStatus assignment "${assignment.id}"`
      );
    }

    if (
      target.kpiAssignmentByAssignmentId &&
      target.kpiAssignmentByAssignmentId.organizationId !== expectedOrganizationId
    ) {
      throw new KpiOwnershipIntegrityError(
        'OWN-033',
        `KPITarget "${target.id}" resolves to organization "${target.kpiAssignmentByAssignmentId.organizationId}", expected "${expectedOrganizationId}"`
      );
    }

    const pStart = toTimestamp(
      statusCandidate.periodStart,
      'status.periodStart',
      'OWN-033'
    );
    const pEnd = toTimestamp(
      statusCandidate.periodEnd,
      'status.periodEnd',
      'OWN-033'
    );

    if (pStart > pEnd) {
      throw new KpiOwnershipIntegrityError(
        'OWN-033',
        `KPIStatus periodStart (${new Date(pStart).toISOString()}) must be <= periodEnd (${new Date(pEnd).toISOString()})`
      );
    }

    if (
      !coversEntirePeriod({
        effectiveFrom: target.effectiveFrom,
        effectiveTo: target.effectiveTo,
        periodStart: pStart,
        periodEnd: pEnd,
        ruleId: 'OWN-033',
      })
    ) {
      throw new KpiOwnershipIntegrityError(
        'OWN-033',
        `KPITarget "${target.id}" does not cover KPIStatus period [${new Date(pStart).toISOString()} - ${new Date(pEnd).toISOString()}]`
      );
    }

    const observationId = statusCandidate.observationId ?? null;
    if (observationId === null) {
      // Nullable observationId is explicitly permitted for non-observation status rows (e.g., NO_DATA / STALE / PROCESSING_ERROR).
      return;
    }

    if (typeof observationId !== 'string' || observationId.trim().length === 0) {
      throw new KpiOwnershipIntegrityError(
        'OWN-033',
        'KPIStatus observationId must be NULL or a non-empty UUID string'
      );
    }

    let resolvedObservation: ObservationValidationRecord | null =
      observation && observation.id === observationId ? observation : null;

    if (!resolvedObservation) {
      if (typeof db?.kPIObservation?.findFirst === 'function') {
        resolvedObservation = await db.kPIObservation.findFirst({
          where: { id: observationId },
        });
      } else if (typeof db?.kPIObservation?.findUnique === 'function') {
        resolvedObservation = await db.kPIObservation.findUnique({
          where: { id: observationId },
        });
      }
    }

    if (!resolvedObservation) {
      throw new KpiOwnershipIntegrityError(
        'OWN-033',
        `KPIStatus references KPIObservation "${observationId}", which does not exist`
      );
    }

    if (
      resolvedObservation.kpiAssignmentByAssignmentId &&
      resolvedObservation.kpiAssignmentByAssignmentId.organizationId !==
        expectedOrganizationId
    ) {
      throw new KpiOwnershipIntegrityError(
        'OWN-033',
        `KPIStatus observationId "${observationId}" belongs to organization "${resolvedObservation.kpiAssignmentByAssignmentId.organizationId}", expected "${expectedOrganizationId}"`
      );
    }

    if (resolvedObservation.assignmentId !== assignment.id) {
      throw new KpiOwnershipIntegrityError(
        'OWN-033',
        `KPIStatus observationId "${observationId}" belongs to assignment "${resolvedObservation.assignmentId}", expected "${assignment.id}"`
      );
    }

    if (resolvedObservation.targetId !== target.id) {
      throw new KpiOwnershipIntegrityError(
        'OWN-033',
        `KPIStatus observationId "${observationId}" references target "${resolvedObservation.targetId}", expected "${target.id}"`
      );
    }

    const obsStart = toTimestamp(
      resolvedObservation.periodStart,
      'observation.periodStart',
      'OWN-033'
    );
    const obsEnd = toTimestamp(
      resolvedObservation.periodEnd,
      'observation.periodEnd',
      'OWN-033'
    );

    if (
      resolvedObservation.periodType !== statusCandidate.periodType ||
      obsStart !== pStart ||
      obsEnd !== pEnd
    ) {
      throw new KpiOwnershipIntegrityError(
        'OWN-033',
        `KPIStatus observationId "${observationId}" period (${resolvedObservation.periodType} [${new Date(obsStart).toISOString()} - ${new Date(obsEnd).toISOString()}]) does not match KPIStatus period (${statusCandidate.periodType} [${new Date(pStart).toISOString()} - ${new Date(pEnd).toISOString()}])`
      );
    }
  }

  /**
   * NWR-OWN-019: Validates `KPIBreach.targetId === KPIObservation.targetId` equality and
   * append-only immutability before creating any `KPIBreach`.
   */
  public validateBreachTargetCoherence(params: {
    breachTargetId: string;
    target: { id: string; assignmentId: string };
    observation: {
      id?: string;
      assignmentId: string;
      targetId: string;
      kpiAssignmentByAssignmentId?: { id: string; organizationId: string } | null;
    };
    assignmentId?: string;
    expectedOrganizationId?: string;
    existingBreach?: {
      id: string;
      observationId: string;
      targetId: string;
      breachType: string;
    } | null;
  }): void {
    const {
      breachTargetId,
      target,
      observation,
      assignmentId,
      expectedOrganizationId,
      existingBreach,
    } = params;

    if (!observation || !observation.id) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-019',
        'KPIBreach requires a persisted KPIObservation with a valid id'
      );
    }

    if (breachTargetId !== target.id) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-019',
        `KPIBreach targetId "${breachTargetId}" does not match KPITarget "${target.id}"`
      );
    }

    if (breachTargetId !== observation.targetId) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-019',
        `KPIBreach targetId "${breachTargetId}" must equal KPIObservation "${observation.id}" targetId "${observation.targetId}"`
      );
    }

    if (target.assignmentId !== observation.assignmentId) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-019',
        `KPITarget "${target.id}" assignmentId "${target.assignmentId}" does not match KPIObservation "${observation.id}" assignmentId "${observation.assignmentId}"`
      );
    }

    if (assignmentId !== undefined && observation.assignmentId !== assignmentId) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-019',
        `KPIObservation "${observation.id}" assignmentId "${observation.assignmentId}" does not match expected assignmentId "${assignmentId}"`
      );
    }

    if (
      expectedOrganizationId &&
      observation.kpiAssignmentByAssignmentId &&
      observation.kpiAssignmentByAssignmentId.organizationId !==
        expectedOrganizationId
    ) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-019',
        `KPIObservation "${observation.id}" belongs to organization "${observation.kpiAssignmentByAssignmentId.organizationId}", expected "${expectedOrganizationId}"`
      );
    }

    if (
      existingBreach &&
      (existingBreach.observationId !== observation.id ||
        existingBreach.targetId !== observation.targetId)
    ) {
      throw new KpiOwnershipIntegrityError(
        'NWR-OWN-019',
        `Immutable KPIBreach "${existingBreach.id}" cannot be reassigned to a different observation or target`
      );
    }
  }
}
