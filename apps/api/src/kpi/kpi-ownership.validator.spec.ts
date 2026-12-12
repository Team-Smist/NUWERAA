import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { KpiBreachService } from './kpi-breach.service';
import { KpiDslParser } from './kpi-dsl.parser';
import { KpiEngineService } from './kpi-engine.service';
import {
  AuthenticatedRequestContext,
  KpiEvaluationLifecycleService,
  SystemExecutionContext,
} from './kpi-evaluation-lifecycle.service';
import { KpiOwnershipValidator } from './kpi-ownership.validator';
import {
  KpiCalculationOutcome,
  KpiOwnershipIntegrityError,
  KpiPeriodType,
  KpiStatusCode,
  KpiTargetType,
  TenantIsolationViolationError,
  ThresholdMode,
} from './kpi.types';

describe('Member 03 Transactional Ownership & Multi-Parent Coherence Validators (Issue #46 / NWR-OWN-DEC-002)', () => {
  const tenantA = 'tenant-org-a-1111';
  const orgA = 'org-a-1111';
  const orgB = 'org-b-2222';

  const defA = 'def-a-1111';
  const defB = 'def-b-2222';
  const defVerA = 'def-ver-a-1111';
  const assignA = 'assign-a-1111';
  const assignOther = 'assign-a-9999';
  const targetA = 'target-a-1111';
  const targetOther = 'target-other-9999';

  const periodStart = new Date('2026-03-01T00:00:00.000Z');
  const periodEnd = new Date('2026-04-01T00:00:00.000Z');

  let validator: KpiOwnershipValidator;

  beforeEach(() => {
    validator = new KpiOwnershipValidator();
  });

  // =========================================================================
  // 1. NWR-OWN-017: KPIAssignment Target-Shape Exclusivity & Organization Match
  // =========================================================================
  describe('1. NWR-OWN-017 — KPIAssignment Target-Shape Exclusivity & Organization Match', () => {
    it('accepts all 5 canonical target shapes when XOR exclusivity and same-Organization ownership hold', async () => {
      // 1) ORGANIZATION: all 4 optional FKs NULL
      await expect(
        validator.validateAssignmentTargetShapeAndOwnership({
          assignment: {
            id: 'assign-org',
            organizationId: orgA,
            kpiDefinitionId: defA,
            targetType: KpiTargetType.ORGANIZATION,
            targetOrganizationUnitId: null,
            targetTeamId: null,
            targetMemberUserId: null,
            targetTeamLeaderUserId: null,
            kpiDefinitionByKpiDefinitionId: { id: defA, organizationId: orgA },
          },
          expectedOrganizationId: orgA,
        })
      ).resolves.toBeUndefined();

      // 2) ORG_UNIT: only targetOrganizationUnitId populated, matching Organization
      await expect(
        validator.validateAssignmentTargetShapeAndOwnership({
          assignment: {
            id: 'assign-ou',
            organizationId: orgA,
            kpiDefinitionId: defA,
            targetType: KpiTargetType.ORG_UNIT,
            targetOrganizationUnitId: 'ou-a-1',
            targetTeamId: null,
            targetMemberUserId: null,
            targetTeamLeaderUserId: null,
            organizationUnitByTargetOrganizationUnitId: {
              id: 'ou-a-1',
              organizationId: orgA,
            },
          },
          expectedOrganizationId: orgA,
        })
      ).resolves.toBeUndefined();

      // 3) TEAM: only targetTeamId populated, matching Organization
      await expect(
        validator.validateAssignmentTargetShapeAndOwnership({
          assignment: {
            id: 'assign-team',
            organizationId: orgA,
            kpiDefinitionId: defA,
            targetType: KpiTargetType.TEAM,
            targetOrganizationUnitId: null,
            targetTeamId: 'team-a-1',
            targetMemberUserId: null,
            targetTeamLeaderUserId: null,
            teamByTargetTeamId: {
              id: 'team-a-1',
              organizationId: orgA,
            },
          },
          expectedOrganizationId: orgA,
        })
      ).resolves.toBeUndefined();

      // 4) MEMBER: only targetMemberUserId populated, matching Organization
      await expect(
        validator.validateAssignmentTargetShapeAndOwnership({
          assignment: {
            id: 'assign-member',
            organizationId: orgA,
            kpiDefinitionId: defA,
            targetType: KpiTargetType.MEMBER,
            targetOrganizationUnitId: null,
            targetTeamId: null,
            targetMemberUserId: 'user-member-a',
            targetTeamLeaderUserId: null,
            userByTargetMemberUserId: {
              id: 'user-member-a',
              organizationId: orgA,
            },
          },
          expectedOrganizationId: orgA,
        })
      ).resolves.toBeUndefined();

      // 5) TEAM_LEADER: only targetTeamLeaderUserId populated, matching Organization
      await expect(
        validator.validateAssignmentTargetShapeAndOwnership({
          assignment: {
            id: 'assign-tl',
            organizationId: orgA,
            kpiDefinitionId: defA,
            targetType: KpiTargetType.TEAM_LEADER,
            targetOrganizationUnitId: null,
            targetTeamId: null,
            targetMemberUserId: null,
            targetTeamLeaderUserId: 'user-tl-a',
            userByTargetTeamLeaderUserId: {
              id: 'user-tl-a',
              organizationId: orgA,
            },
          },
          expectedOrganizationId: orgA,
        })
      ).resolves.toBeUndefined();
    });

    it('rejects ORGANIZATION shape if any optional target FK is non-null', async () => {
      await expect(
        validator.validateAssignmentTargetShapeAndOwnership({
          assignment: {
            id: assignA,
            organizationId: orgA,
            kpiDefinitionId: defA,
            targetType: KpiTargetType.ORGANIZATION,
            targetTeamId: 'team-a-1',
          },
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({
        name: 'KpiOwnershipIntegrityError',
        ruleId: 'NWR-OWN-017',
      });
    });

    it('rejects zero-target and multi-target violations for ORG_UNIT, TEAM, MEMBER, and TEAM_LEADER', async () => {
      // Zero-target on TEAM
      await expect(
        validator.validateAssignmentTargetShapeAndOwnership({
          assignment: {
            id: assignA,
            organizationId: orgA,
            kpiDefinitionId: defA,
            targetType: KpiTargetType.TEAM,
            targetTeamId: null,
          },
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'NWR-OWN-017' });

      // Multi-target: TEAM with both targetTeamId and targetOrganizationUnitId populated
      await expect(
        validator.validateAssignmentTargetShapeAndOwnership({
          assignment: {
            id: assignA,
            organizationId: orgA,
            kpiDefinitionId: defA,
            targetType: KpiTargetType.TEAM,
            targetOrganizationUnitId: 'ou-a-1',
            targetTeamId: 'team-a-1',
          },
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'NWR-OWN-017' });

      // Wrong target slot: MEMBER with targetTeamLeaderUserId populated instead of targetMemberUserId
      await expect(
        validator.validateAssignmentTargetShapeAndOwnership({
          assignment: {
            id: assignA,
            organizationId: orgA,
            kpiDefinitionId: defA,
            targetType: KpiTargetType.MEMBER,
            targetMemberUserId: null,
            targetTeamLeaderUserId: 'user-tl-a',
          },
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'NWR-OWN-017' });
    });

    it('rejects cross-organization target entities, cross-organization KPIDefinition, and cross-organization reassignment', async () => {
      // Cross-organization Team via relation
      await expect(
        validator.validateAssignmentTargetShapeAndOwnership({
          assignment: {
            id: assignA,
            organizationId: orgA,
            kpiDefinitionId: defA,
            targetType: KpiTargetType.TEAM,
            targetTeamId: 'team-foreign-b',
            teamByTargetTeamId: {
              id: 'team-foreign-b',
              organizationId: orgB,
            },
          },
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'NWR-OWN-017' });

      // Cross-organization Member User via transactional db lookup
      const dbWithForeignUser = {
        user: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
      };
      await expect(
        validator.validateAssignmentTargetShapeAndOwnership({
          assignment: {
            id: assignA,
            organizationId: orgA,
            kpiDefinitionId: defA,
            targetType: KpiTargetType.MEMBER,
            targetMemberUserId: 'user-foreign-b',
          },
          expectedOrganizationId: orgA,
          db: dbWithForeignUser,
        })
      ).rejects.toMatchObject({ ruleId: 'NWR-OWN-017' });

      // Cross-organization KPIDefinition
      await expect(
        validator.validateAssignmentTargetShapeAndOwnership({
          assignment: {
            id: assignA,
            organizationId: orgA,
            kpiDefinitionId: defB,
            targetType: KpiTargetType.ORGANIZATION,
            kpiDefinitionByKpiDefinitionId: {
              id: defB,
              organizationId: orgB,
            },
          },
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'NWR-OWN-017' });

      // Cross-organization UPDATE reassignment
      await expect(
        validator.validateAssignmentTargetShapeAndOwnership({
          assignment: {
            id: assignA,
            organizationId: orgA,
            kpiDefinitionId: defA,
            targetType: KpiTargetType.ORGANIZATION,
          },
          expectedOrganizationId: orgA,
          previousAssignment: {
            id: assignA,
            organizationId: orgB,
          },
        })
      ).rejects.toMatchObject({ ruleId: 'NWR-OWN-017' });
    });
  });

  // =========================================================================
  // 2. OWN-030: KPIFormulaVariable Cross-Parent Organization Coherence
  // =========================================================================
  describe('2. OWN-030 — KPIFormulaVariable Cross-Parent Organization Coherence', () => {
    it('accepts formula variables whose SemanticVariables belong to the KPIDefinition Organization', async () => {
      await expect(
        validator.validateFormulaVariablesOrganizationCoherence({
          definitionVersion: {
            id: defVerA,
            kpiDefinitionId: defA,
            effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
            effectiveTo: null,
            kpiDefinitionByKpiDefinitionId: { id: defA, organizationId: orgA },
          },
          formulaVariables: [
            {
              id: 'fv-1',
              definitionVersionId: defVerA,
              semanticVariableId: 'sem-a-1',
              variableAlias: 'revenue',
              semanticVariableBySemanticVariableId: {
                id: 'sem-a-1',
                organizationId: orgA,
              },
            },
          ],
          expectedOrganizationId: orgA,
        })
      ).resolves.toBeUndefined();
    });

    it('rejects cross-organization SemanticVariable binding (via relation and via db lookup) and cross-organization KPIDefinition', async () => {
      // Cross-organization SemanticVariable via relation
      await expect(
        validator.validateFormulaVariablesOrganizationCoherence({
          definitionVersion: {
            id: defVerA,
            kpiDefinitionId: defA,
            effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
            kpiDefinitionByKpiDefinitionId: { id: defA, organizationId: orgA },
          },
          formulaVariables: [
            {
              id: 'fv-foreign',
              definitionVersionId: defVerA,
              semanticVariableId: 'sem-b-99',
              variableAlias: 'revenue',
              semanticVariableBySemanticVariableId: {
                id: 'sem-b-99',
                organizationId: orgB,
              },
            },
          ],
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'OWN-030' });

      // Cross-organization SemanticVariable via transactional db delegate
      await expect(
        validator.validateFormulaVariablesOrganizationCoherence({
          definitionVersion: {
            id: defVerA,
            kpiDefinitionId: defA,
            effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
          },
          formulaVariables: [
            {
              id: 'fv-foreign-db',
              definitionVersionId: defVerA,
              semanticVariableId: 'sem-b-99',
              variableAlias: 'revenue',
            },
          ],
          expectedOrganizationId: orgA,
          db: {
            semanticVariable: {
              findUnique: jest.fn().mockResolvedValue({
                id: 'sem-b-99',
                organizationId: orgB,
              }),
            },
          },
        })
      ).rejects.toMatchObject({ ruleId: 'OWN-030' });

      // Cross-organization KPIDefinition parent on KPIDefinitionVersion
      await expect(
        validator.validateFormulaVariablesOrganizationCoherence({
          definitionVersion: {
            id: defVerA,
            kpiDefinitionId: defB,
            effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
            kpiDefinitionByKpiDefinitionId: { id: defB, organizationId: orgB },
          },
          formulaVariables: [],
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'OWN-030' });
    });
  });

  // =========================================================================
  // 3. NWR-OWN-018 (OWN-032): Multi-Parent KPIObservation Coherence
  // =========================================================================
  describe('3. NWR-OWN-018 (OWN-032) — Multi-Parent KPIObservation Coherence', () => {
    const baseAssignment = {
      id: assignA,
      organizationId: orgA,
      kpiDefinitionId: defA,
      targetType: KpiTargetType.ORGANIZATION,
    };
    const baseDefVersion = {
      id: defVerA,
      kpiDefinitionId: defA,
      effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
      effectiveTo: new Date('2026-07-01T00:00:00.000Z'),
      kpiDefinitionByKpiDefinitionId: { id: defA, organizationId: orgA },
    };
    const baseTarget = {
      id: targetA,
      assignmentId: assignA,
      effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
      effectiveTo: new Date('2026-07-01T00:00:00.000Z'),
      kpiAssignmentByAssignmentId: { id: assignA, organizationId: orgA },
    };
    const validObsCandidate = {
      id: 'obs-a-1',
      assignmentId: assignA,
      definitionVersionId: defVerA,
      targetId: targetA,
      periodType: KpiPeriodType.MONTHLY,
      periodStart,
      periodEnd,
      calculationOutcome: KpiCalculationOutcome.SUCCESS,
      configVersion: 'v1.0.0',
    };

    it('accepts coherent KPIObservation where Assignment, KPIDefinitionVersion, KPITarget, and period match', async () => {
      await expect(
        validator.validateObservationMultiParentCoherence({
          observationCandidate: validObsCandidate,
          assignment: baseAssignment,
          definitionVersion: baseDefVersion,
          target: baseTarget,
          expectedOrganizationId: orgA,
        })
      ).resolves.toBeUndefined();
    });

    it('rejects mismatched KPIDefinitionVersion.kpiDefinitionId, cross-assignment/cross-org KPITarget, out-of-window target, invalid period, and parent reassignment', async () => {
      // 1) KPIDefinitionVersion belongs to a different KPIDefinition
      await expect(
        validator.validateObservationMultiParentCoherence({
          observationCandidate: validObsCandidate,
          assignment: baseAssignment,
          definitionVersion: { ...baseDefVersion, kpiDefinitionId: defB },
          target: baseTarget,
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'NWR-OWN-018' });

      // 2) KPITarget belongs to a different KPIAssignment
      await expect(
        validator.validateObservationMultiParentCoherence({
          observationCandidate: validObsCandidate,
          assignment: baseAssignment,
          definitionVersion: baseDefVersion,
          target: { ...baseTarget, assignmentId: assignOther },
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'NWR-OWN-018' });

      // 3) KPITarget resolves to foreign Organization
      await expect(
        validator.validateObservationMultiParentCoherence({
          observationCandidate: validObsCandidate,
          assignment: baseAssignment,
          definitionVersion: baseDefVersion,
          target: {
            ...baseTarget,
            kpiAssignmentByAssignmentId: { id: assignA, organizationId: orgB },
          },
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'NWR-OWN-018' });

      // 4) KPITarget does not cover evaluation period
      await expect(
        validator.validateObservationMultiParentCoherence({
          observationCandidate: validObsCandidate,
          assignment: baseAssignment,
          definitionVersion: baseDefVersion,
          target: {
            ...baseTarget,
            effectiveTo: new Date('2026-03-15T00:00:00.000Z'),
          },
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'NWR-OWN-018' });

      // 5) periodStart > periodEnd
      await expect(
        validator.validateObservationMultiParentCoherence({
          observationCandidate: {
            ...validObsCandidate,
            periodStart: new Date('2026-04-02T00:00:00.000Z'),
            periodEnd: new Date('2026-04-01T00:00:00.000Z'),
          },
          assignment: baseAssignment,
          definitionVersion: baseDefVersion,
          target: baseTarget,
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'NWR-OWN-018' });

      // 6) Reassignment of existing KPIObservation parent
      await expect(
        validator.validateObservationMultiParentCoherence({
          observationCandidate: validObsCandidate,
          assignment: baseAssignment,
          definitionVersion: baseDefVersion,
          target: baseTarget,
          expectedOrganizationId: orgA,
          existingObservation: {
            ...validObsCandidate,
            targetId: targetOther,
          },
        })
      ).rejects.toMatchObject({ ruleId: 'NWR-OWN-018' });
    });
  });

  // =========================================================================
  // 4. OWN-033: KPIStatus Coherence & Nullable observationId
  // =========================================================================
  describe('4. OWN-033 — KPIStatus Coherence & Nullable vs Populated observationId', () => {
    const baseAssignment = {
      id: assignA,
      organizationId: orgA,
      kpiDefinitionId: defA,
      targetType: KpiTargetType.ORGANIZATION,
    };
    const baseTarget = {
      id: targetA,
      assignmentId: assignA,
      effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
      effectiveTo: new Date('2026-07-01T00:00:00.000Z'),
      kpiAssignmentByAssignmentId: { id: assignA, organizationId: orgA },
    };
    const matchingObservation = {
      id: 'obs-match-1',
      assignmentId: assignA,
      definitionVersionId: defVerA,
      targetId: targetA,
      periodType: KpiPeriodType.MONTHLY,
      periodStart,
      periodEnd,
      configVersion: 'v1.0.0',
      kpiAssignmentByAssignmentId: { id: assignA, organizationId: orgA },
    };

    it('explicitly permits observationId = NULL (e.g., NO_DATA / STALE) when KPIAssignment, KPITarget, Organization, and period match', async () => {
      await expect(
        validator.validateStatusMultiParentCoherence({
          statusCandidate: {
            id: 'status-null-obs',
            assignmentId: assignA,
            observationId: null,
            targetId: targetA,
            periodType: KpiPeriodType.MONTHLY,
            periodStart,
            periodEnd,
            status: KpiStatusCode.NO_DATA,
            configVersion: 'v1.0.0',
          },
          assignment: baseAssignment,
          target: baseTarget,
          expectedOrganizationId: orgA,
        })
      ).resolves.toBeUndefined();
    });

    it('accepts populated observationId when KPIObservation matches assignmentId, targetId, Organization, and period', async () => {
      await expect(
        validator.validateStatusMultiParentCoherence({
          statusCandidate: {
            id: 'status-linked-obs',
            assignmentId: assignA,
            observationId: 'obs-match-1',
            targetId: targetA,
            periodType: KpiPeriodType.MONTHLY,
            periodStart,
            periodEnd,
            status: KpiStatusCode.ON_TRACK,
            configVersion: 'v1.0.0',
          },
          assignment: baseAssignment,
          target: baseTarget,
          observation: matchingObservation,
          expectedOrganizationId: orgA,
        })
      ).resolves.toBeUndefined();
    });

    it('rejects cross-assignment target even when observationId = NULL, and rejects mismatched or cross-org observationId links', async () => {
      // 1) observationId = NULL but target belongs to another assignment
      await expect(
        validator.validateStatusMultiParentCoherence({
          statusCandidate: {
            assignmentId: assignA,
            observationId: null,
            targetId: targetOther,
            periodType: KpiPeriodType.MONTHLY,
            periodStart,
            periodEnd,
            status: KpiStatusCode.NO_DATA,
            configVersion: 'v1.0.0',
          },
          assignment: baseAssignment,
          target: { ...baseTarget, id: targetOther, assignmentId: assignOther },
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'OWN-033' });

      // 2) Populated observationId does not exist
      await expect(
        validator.validateStatusMultiParentCoherence({
          statusCandidate: {
            assignmentId: assignA,
            observationId: 'obs-missing',
            targetId: targetA,
            periodType: KpiPeriodType.MONTHLY,
            periodStart,
            periodEnd,
            status: KpiStatusCode.WARNING,
            configVersion: 'v1.0.0',
          },
          assignment: baseAssignment,
          target: baseTarget,
          expectedOrganizationId: orgA,
          db: {
            kPIObservation: { findFirst: jest.fn().mockResolvedValue(null) },
          },
        })
      ).rejects.toMatchObject({ ruleId: 'OWN-033' });

      // 3) Populated observationId belongs to a different KPIAssignment
      await expect(
        validator.validateStatusMultiParentCoherence({
          statusCandidate: {
            assignmentId: assignA,
            observationId: 'obs-other-assign',
            targetId: targetA,
            periodType: KpiPeriodType.MONTHLY,
            periodStart,
            periodEnd,
            status: KpiStatusCode.WARNING,
            configVersion: 'v1.0.0',
          },
          assignment: baseAssignment,
          target: baseTarget,
          observation: {
            ...matchingObservation,
            id: 'obs-other-assign',
            assignmentId: assignOther,
          },
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'OWN-033' });

      // 4) Populated observationId belongs to a foreign Organization
      await expect(
        validator.validateStatusMultiParentCoherence({
          statusCandidate: {
            assignmentId: assignA,
            observationId: 'obs-foreign-org',
            targetId: targetA,
            periodType: KpiPeriodType.MONTHLY,
            periodStart,
            periodEnd,
            status: KpiStatusCode.WARNING,
            configVersion: 'v1.0.0',
          },
          assignment: baseAssignment,
          target: baseTarget,
          observation: {
            ...matchingObservation,
            id: 'obs-foreign-org',
            kpiAssignmentByAssignmentId: { id: assignA, organizationId: orgB },
          },
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'OWN-033' });

      // 5) Populated observationId has mismatched targetId
      await expect(
        validator.validateStatusMultiParentCoherence({
          statusCandidate: {
            assignmentId: assignA,
            observationId: 'obs-wrong-target',
            targetId: targetA,
            periodType: KpiPeriodType.MONTHLY,
            periodStart,
            periodEnd,
            status: KpiStatusCode.WARNING,
            configVersion: 'v1.0.0',
          },
          assignment: baseAssignment,
          target: baseTarget,
          observation: {
            ...matchingObservation,
            id: 'obs-wrong-target',
            targetId: targetOther,
          },
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'OWN-033' });

      // 6) Populated observationId has mismatched evaluation period
      await expect(
        validator.validateStatusMultiParentCoherence({
          statusCandidate: {
            assignmentId: assignA,
            observationId: 'obs-wrong-period',
            targetId: targetA,
            periodType: KpiPeriodType.MONTHLY,
            periodStart,
            periodEnd,
            status: KpiStatusCode.WARNING,
            configVersion: 'v1.0.0',
          },
          assignment: baseAssignment,
          target: baseTarget,
          observation: {
            ...matchingObservation,
            id: 'obs-wrong-period',
            periodEnd: new Date('2026-05-01T00:00:00.000Z'),
          },
          expectedOrganizationId: orgA,
        })
      ).rejects.toMatchObject({ ruleId: 'OWN-033' });

      // 7) Reassignment of existing KPIStatus across assignments
      await expect(
        validator.validateStatusMultiParentCoherence({
          statusCandidate: {
            assignmentId: assignA,
            observationId: null,
            targetId: targetA,
            periodType: KpiPeriodType.MONTHLY,
            periodStart,
            periodEnd,
            status: KpiStatusCode.NO_DATA,
            configVersion: 'v1.0.0',
          },
          assignment: baseAssignment,
          target: baseTarget,
          expectedOrganizationId: orgA,
          existingStatus: { id: 'status-1', assignmentId: assignOther },
        })
      ).rejects.toMatchObject({ ruleId: 'OWN-033' });
    });
  });

  // =========================================================================
  // 5. NWR-OWN-019: KPIBreach Target Equality & Immutability
  // =========================================================================
  describe('5. NWR-OWN-019 — KPIBreach Target Equality & Immutability', () => {
    const sampleTarget = {
      id: targetA,
      assignmentId: assignA,
      versionNo: 1,
      targetValue: 100,
      thresholdMode: ThresholdMode.ABSOLUTE,
      comparisonOperator: '>=',
      direction: 'HIGHER_IS_BETTER',
      warningThreshold: 80,
      criticalThreshold: 60,
      inclusive: true,
      thresholdUnit: 'USD',
      effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
      effectiveTo: null,
    };

    const sampleObservation = {
      id: 'obs-breach-1',
      assignmentId: assignA,
      definitionVersionId: defVerA,
      targetId: targetA,
      periodType: KpiPeriodType.MONTHLY,
      periodStart,
      periodEnd,
      value: 50,
      calculationOutcome: KpiCalculationOutcome.SUCCESS,
      dataFreshness: 'FRESH',
      calculatedAt: new Date('2026-03-15T00:00:00.000Z'),
      configVersion: 'v1.0.0',
    };

    it('rejects KPIBreach creation when target.id !== observation.targetId or explicit breachTargetId mismatches', async () => {
      const prismaStub: any = {
        kPIBreach: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn(),
        },
      };
      const breachService = new KpiBreachService(prismaStub, validator);

      // Mismatch 1: observation.targetId differs from target.id
      await expect(
        breachService.handleBreachLifecycle({
          tenantId: tenantA,
          assignmentId: assignA,
          target: sampleTarget,
          observation: { ...sampleObservation, targetId: targetOther },
          status: KpiStatusCode.CRITICAL,
          calculatedValue: 50,
        })
      ).rejects.toMatchObject({
        name: 'KpiOwnershipIntegrityError',
        ruleId: 'NWR-OWN-019',
      });
      expect(prismaStub.kPIBreach.create).not.toHaveBeenCalled();

      // Mismatch 2: explicit breachTargetId override differs from observation.targetId
      await expect(
        breachService.handleBreachLifecycle({
          tenantId: tenantA,
          assignmentId: assignA,
          target: sampleTarget,
          observation: sampleObservation,
          status: KpiStatusCode.WARNING,
          calculatedValue: 75,
          breachTargetId: targetOther,
        })
      ).rejects.toMatchObject({ ruleId: 'NWR-OWN-019' });
      expect(prismaStub.kPIBreach.create).not.toHaveBeenCalled();

      // Mismatch 3: target.assignmentId differs from observation.assignmentId
      await expect(
        breachService.handleBreachLifecycle({
          tenantId: tenantA,
          assignmentId: assignA,
          target: { ...sampleTarget, assignmentId: assignOther },
          observation: sampleObservation,
          status: KpiStatusCode.CRITICAL,
          calculatedValue: 50,
        })
      ).rejects.toMatchObject({ ruleId: 'NWR-OWN-019' });
      expect(prismaStub.kPIBreach.create).not.toHaveBeenCalled();
    });

    it('preserves strict KPIBreach immutability (create-only; no update, upsert, or delete methods)', async () => {
      const prismaStub: any = {
        kPIBreach: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockImplementation(({ data }: any) =>
            Promise.resolve(data)
          ),
          update: jest.fn(),
          upsert: jest.fn(),
          delete: jest.fn(),
        },
      };
      const breachService = new KpiBreachService(prismaStub, validator);

      // Verify service surface exposes no mutation/deletion methods for historical breaches
      expect((breachService as any).updateBreach).toBeUndefined();
      expect((breachService as any).upsertBreach).toBeUndefined();
      expect((breachService as any).deleteBreach).toBeUndefined();

      const created = await breachService.handleBreachLifecycle({
        tenantId: tenantA,
        assignmentId: assignA,
        target: sampleTarget,
        observation: sampleObservation,
        status: KpiStatusCode.CRITICAL,
        calculatedValue: 50,
      });

      expect(created.action).toBe('CREATED');
      expect(created.breach?.targetId).toBe(sampleObservation.targetId);
      expect(prismaStub.kPIBreach.create).toHaveBeenCalledTimes(1);
      expect(prismaStub.kPIBreach.update).not.toHaveBeenCalled();
      expect(prismaStub.kPIBreach.upsert).not.toHaveBeenCalled();
      expect(prismaStub.kPIBreach.delete).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // 6. End-to-End Transactional Lifecycle Integration & Atomic Rollback Tests
  // =========================================================================
  describe('6. End-to-End Lifecycle Integration, Nullable KPIStatus Persistence & Atomic Rollback', () => {
    let lifecycleService: KpiEvaluationLifecycleService;
    let prismaMock: any;
    let observationsStore: any[];
    let statusesStore: any[];
    let breachesStore: any[];
    let auditEventsStore: any[];

    let currentAssignment: any;
    let currentDefVersion: any;

    const systemContext: SystemExecutionContext = {
      isSystemJob: true,
      systemActorKey: 'kpi-engine-evaluation-lifecycle',
      tenantId: tenantA,
    };

    const teamLeaderContext: AuthenticatedRequestContext = {
      domain: 'CUSTOMER',
      actorId: 'user-tl-a',
      tenantId: tenantA,
      organizationId: orgA,
      role: 'TEAM_LEADER',
      permissionCodes: ['ADMINISTER', 'VIEW'],
      organizationUnitScopeIds: ['ou-a-1'],
      teamScopeIds: ['team-a-1'],
    };

    beforeEach(async () => {
      observationsStore = [];
      statusesStore = [];
      breachesStore = [];
      auditEventsStore = [];

      currentAssignment = {
        id: assignA,
        organizationId: orgA,
        kpiDefinitionId: defA,
        targetOrganizationUnitId: null,
        targetTeamId: 'team-a-1',
        targetMemberUserId: null,
        targetTeamLeaderUserId: null,
        targetType: KpiTargetType.TEAM,
        createdByUserId: 'user-admin-a',
        status: 'ACTIVE',
        effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
        effectiveTo: null,
        kpiDefinitionByKpiDefinitionId: {
          id: defA,
          organizationId: orgA,
          code: 'TEAM_REVENUE_KPI',
        },
        teamByTargetTeamId: {
          id: 'team-a-1',
          organizationId: orgA,
          organizationUnitId: 'ou-a-1',
        },
        kpiTargetByAssignmentId: [
          {
            id: targetA,
            assignmentId: assignA,
            versionNo: 1,
            targetValue: '100.000000',
            thresholdMode: ThresholdMode.ABSOLUTE,
            comparisonOperator: '>=',
            direction: 'HIGHER_IS_BETTER',
            warningThreshold: '80.000000',
            criticalThreshold: '60.000000',
            inclusive: true,
            thresholdUnit: 'USD',
            effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
            effectiveTo: null,
          },
        ],
      };

      currentDefVersion = {
        id: defVerA,
        kpiDefinitionId: defA,
        versionNo: 1,
        formulaDsl: 'SUM(revenue)',
        aggregation: 'SUM',
        effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
        effectiveTo: null,
        status: 'ACTIVE',
        kpiDefinitionByKpiDefinitionId: {
          id: defA,
          organizationId: orgA,
        },
        kpiFormulaVariableByDefinitionVersionId: [
          {
            id: 'fv-rev',
            definitionVersionId: defVerA,
            semanticVariableId: 'sem-rev-a',
            variableAlias: 'revenue',
            isRequired: true,
            semanticVariableBySemanticVariableId: {
              id: 'sem-rev-a',
              organizationId: orgA,
            },
          },
        ],
      };

      prismaMock = {
        organization: {
          findUnique: jest.fn().mockImplementation(({ where }: any) =>
            where.tenantId === tenantA
              ? Promise.resolve({ id: orgA, tenantId: tenantA, status: 'ACTIVE' })
              : Promise.resolve(null)
          ),
        },
        user: {
          findFirst: jest.fn().mockImplementation(({ where }: any) =>
            where.id === 'user-tl-a' && where.organizationId === orgA
              ? Promise.resolve({ id: 'user-tl-a', organizationId: orgA })
              : Promise.resolve(null)
          ),
        },
        kPIAssignment: {
          findFirst: jest.fn().mockImplementation(({ where }: any) =>
            where.id === assignA && where.organizationId === orgA
              ? Promise.resolve(currentAssignment)
              : Promise.resolve(null)
          ),
        },
        kPIDefinitionVersion: {
          findMany: jest.fn().mockImplementation(() =>
            Promise.resolve([currentDefVersion])
          ),
        },
        kPITarget: {
          findFirst: jest.fn().mockImplementation(({ where }: any) => {
            const match = currentAssignment.kpiTargetByAssignmentId.find(
              (t: any) => t.id === where.id
            );
            if (match) return Promise.resolve(match);
            if (where.id === targetOther) {
              return Promise.resolve({
                id: targetOther,
                assignmentId: assignOther,
                effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
                effectiveTo: null,
              });
            }
            return Promise.resolve(null);
          }),
        },
        kPIObservation: {
          findFirst: jest.fn().mockImplementation(({ where }: any) => {
            const found = observationsStore.find((o) => {
              if (where.id && o.id !== where.id) return false;
              if (where.assignmentId && o.assignmentId !== where.assignmentId)
                return false;
              if (
                where.definitionVersionId &&
                o.definitionVersionId !== where.definitionVersionId
              )
                return false;
              if (where.targetId && o.targetId !== where.targetId) return false;
              if (where.periodType && o.periodType !== where.periodType)
                return false;
              if (
                where.periodStart &&
                o.periodStart.getTime() !== where.periodStart.getTime()
              )
                return false;
              if (
                where.periodEnd &&
                o.periodEnd.getTime() !== where.periodEnd.getTime()
              )
                return false;
              return true;
            });
            return Promise.resolve(found ?? null);
          }),
          create: jest.fn().mockImplementation(({ data }: any) => {
            observationsStore.push(data);
            return Promise.resolve(data);
          }),
        },
        kPIStatus: {
          findFirst: jest.fn().mockImplementation(({ where }: any) => {
            const found = statusesStore.find(
              (s) =>
                s.assignmentId === where.assignmentId &&
                s.periodType === where.periodType &&
                s.periodStart.getTime() === where.periodStart.getTime() &&
                s.periodEnd.getTime() === where.periodEnd.getTime()
            );
            return Promise.resolve(found ?? null);
          }),
          upsert: jest.fn().mockImplementation(({ where, create, update }: any) => {
            const key = where.assignmentId_periodType_periodStart_periodEnd;
            const idx = statusesStore.findIndex(
              (s) =>
                s.assignmentId === key.assignmentId &&
                s.periodType === key.periodType &&
                s.periodStart.getTime() === key.periodStart.getTime() &&
                s.periodEnd.getTime() === key.periodEnd.getTime()
            );
            if (idx >= 0) {
              statusesStore[idx] = { ...statusesStore[idx], ...update };
              return Promise.resolve(statusesStore[idx]);
            }
            statusesStore.push(create);
            return Promise.resolve(create);
          }),
        },
        kPIBreach: {
          findFirst: jest.fn().mockImplementation(({ where }: any) => {
            const found = breachesStore.find(
              (b) =>
                b.observationId === where.observationId &&
                b.targetId === where.targetId &&
                b.breachType === where.breachType
            );
            return Promise.resolve(found ?? null);
          }),
          create: jest.fn().mockImplementation(({ data }: any) => {
            breachesStore.push(data);
            return Promise.resolve(data);
          }),
        },
        auditEvent: {
          create: jest.fn().mockImplementation(({ data }: any) => {
            auditEventsStore.push(data);
            return Promise.resolve(data);
          }),
        },
        // Realistic atomic rollback simulation when any step inside $transaction throws
        $transaction: jest.fn().mockImplementation(async (fn: any) => {
          const obsSnap = [...observationsStore];
          const statusSnap = [...statusesStore];
          const breachSnap = [...breachesStore];
          const auditSnap = [...auditEventsStore];
          try {
            return await fn(prismaMock);
          } catch (err) {
            observationsStore = obsSnap;
            statusesStore = statusSnap;
            breachesStore = breachSnap;
            auditEventsStore = auditSnap;
            throw err;
          }
        }),
      };

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          KpiDslParser,
          KpiEngineService,
          KpiOwnershipValidator,
          KpiBreachService,
          KpiEvaluationLifecycleService,
          { provide: PrismaService, useValue: prismaMock },
        ],
      }).compile();

      lifecycleService = module.get(KpiEvaluationLifecycleService);
    });

    it('rejects evaluateAssignment with zero partial DB writes when KPIAssignment violates NWR-OWN-017 or KPIFormulaVariable violates OWN-030', async () => {
      // 1) NWR-OWN-017 violation: TEAM assignment also sets targetOrganizationUnitId
      currentAssignment = {
        ...currentAssignment,
        targetOrganizationUnitId: 'ou-a-1',
      };

      await expect(
        lifecycleService.evaluateAssignment({
          assignmentId: assignA,
          periodStart,
          periodEnd,
          observations: [
            {
              variableAlias: 'revenue',
              value: 50,
              recordedAt: new Date('2026-03-10T00:00:00.000Z'),
            },
          ],
          context: teamLeaderContext,
        })
      ).rejects.toThrow(KpiOwnershipIntegrityError);

      expect(observationsStore).toHaveLength(0);
      expect(statusesStore).toHaveLength(0);
      expect(breachesStore).toHaveLength(0);
      expect(auditEventsStore).toHaveLength(0);

      // 2) Restore valid TEAM shape, then inject OWN-030 cross-org SemanticVariable
      currentAssignment = {
        ...currentAssignment,
        targetOrganizationUnitId: null,
      };
      currentDefVersion = {
        ...currentDefVersion,
        kpiFormulaVariableByDefinitionVersionId: [
          {
            id: 'fv-rev-cross-org',
            definitionVersionId: defVerA,
            semanticVariableId: 'sem-rev-b',
            variableAlias: 'revenue',
            isRequired: true,
            semanticVariableBySemanticVariableId: {
              id: 'sem-rev-b',
              organizationId: orgB,
            },
          },
        ],
      };

      await expect(
        lifecycleService.evaluateAssignment({
          assignmentId: assignA,
          periodStart,
          periodEnd,
          observations: [
            {
              variableAlias: 'revenue',
              value: 50,
              recordedAt: new Date('2026-03-10T00:00:00.000Z'),
            },
          ],
          context: systemContext,
        })
      ).rejects.toMatchObject({ ruleId: 'OWN-030' });

      expect(observationsStore).toHaveLength(0);
      expect(statusesStore).toHaveLength(0);
      expect(breachesStore).toHaveLength(0);
      expect(auditEventsStore).toHaveLength(0);
    });

    it('persists KPIStatus with observationId = NULL (NO_DATA) and upgrades to populated observationId cleanly under OWN-033, rolling back mismatched links', async () => {
      // 1) Persist standalone NO_DATA KPIStatus with observationId = NULL
      const nullObsStatus = await lifecycleService.upsertVerifiedKpiStatus({
        assignmentId: assignA,
        targetId: targetA,
        observationId: null,
        periodStart,
        periodEnd,
        periodType: KpiPeriodType.MONTHLY,
        status: KpiStatusCode.NO_DATA,
        context: teamLeaderContext,
      });

      expect(nullObsStatus.observationId).toBeNull();
      expect(nullObsStatus.status).toBe(KpiStatusCode.NO_DATA);
      expect(statusesStore).toHaveLength(1);
      expect(auditEventsStore).toHaveLength(1);

      // 2) Negative: attempt to update that KPIStatus with an observationId from another assignment -> rolls back atomically
      observationsStore.push({
        id: 'obs-other-assignment',
        assignmentId: assignOther,
        definitionVersionId: defVerA,
        targetId: targetOther,
        periodType: KpiPeriodType.MONTHLY,
        periodStart,
        periodEnd,
        configVersion: 'v1.0.0',
      });

      await expect(
        lifecycleService.upsertVerifiedKpiStatus({
          assignmentId: assignA,
          targetId: targetA,
          observationId: 'obs-other-assignment',
          periodStart,
          periodEnd,
          periodType: KpiPeriodType.MONTHLY,
          status: KpiStatusCode.WARNING,
          context: teamLeaderContext,
        })
      ).rejects.toMatchObject({ ruleId: 'OWN-033' });

      // Status remains untouched (NO_DATA, observationId = null) and no extra audit event committed
      expect(statusesStore[0].observationId).toBeNull();
      expect(statusesStore[0].status).toBe(KpiStatusCode.NO_DATA);
      expect(auditEventsStore).toHaveLength(1);

      // 3) Run full evaluateAssignment -> creates valid KPIObservation and upgrades KPIStatus to populated observationId
      const evalRes = await lifecycleService.evaluateAssignment({
        assignmentId: assignA,
        periodStart,
        periodEnd,
        observations: [
          {
            variableAlias: 'revenue',
            value: 125,
            recordedAt: new Date('2026-03-12T10:00:00.000Z'),
          },
        ],
        context: teamLeaderContext,
      });

      expect(evalRes.statusCode).toBe(KpiStatusCode.ON_TRACK);
      expect(evalRes.status.observationId).toBe(evalRes.observation.id);
      expect(statusesStore).toHaveLength(1);
      expect(statusesStore[0].observationId).toBe(evalRes.observation.id);

      // 4) Negative caller-scope test: out-of-scope TEAM_LEADER cannot persist KPIStatus for team-a-1
      const outOfScopeLeader: AuthenticatedRequestContext = {
        ...teamLeaderContext,
        actorId: 'user-tl-a',
        teamScopeIds: ['team-other-999'],
      };
      await expect(
        lifecycleService.upsertVerifiedKpiStatus({
          assignmentId: assignA,
          targetId: targetA,
          observationId: null,
          periodStart,
          periodEnd,
          status: KpiStatusCode.STALE,
          context: outOfScopeLeader,
        })
      ).rejects.toThrow(TenantIsolationViolationError);
    });

    it('rolls back KPIObservation and KPIStatus atomically if NWR-OWN-019 breach target integrity fails inside $transaction', async () => {
      // Simulate corrupted existing KPIBreach row with drifted targetId returned after KPIObservation & KPIStatus writes
      prismaMock.kPIBreach.findFirst.mockResolvedValueOnce({
        id: 'breach-drifted-1',
        observationId: 'obs-any',
        targetId: targetOther,
        breachType: 'CRITICAL',
        detectedAt: new Date('2026-03-15T10:00:00.000Z'),
        configVersion: 'v1.0.0',
      });

      await expect(
        lifecycleService.evaluateAssignment({
          assignmentId: assignA,
          periodStart,
          periodEnd,
          observations: [
            {
              variableAlias: 'revenue',
              value: 40, // < critical 60 -> reaches NWR-OWN-019 inside breachService after observation + status writes
              recordedAt: new Date('2026-03-15T10:00:00.000Z'),
            },
          ],
          context: systemContext,
        })
      ).rejects.toMatchObject({ ruleId: 'NWR-OWN-019' });

      // Atomic transaction rollback verified: zero observations, statuses, breaches, or audit events survive
      expect(observationsStore).toHaveLength(0);
      expect(statusesStore).toHaveLength(0);
      expect(breachesStore).toHaveLength(0);
      expect(auditEventsStore).toHaveLength(0);
    });
  });
});
