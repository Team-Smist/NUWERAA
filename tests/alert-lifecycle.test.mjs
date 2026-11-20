import test from "node:test";
import assert from "node:assert/strict";

import {
  transitionAlert,
  AlertLifecycleError,
} from "../packages/shared/dist/alert-lifecycle.js";

const baseActor = {
  domain: "CUSTOMER",
  actorId: "user-1",
  tenantId: "tenant-1",
  organizationId: "org-1",
  role: "TEAM_LEADER",
  permissionCodes: ["UPDATE"],
  organizationUnitScopeIds: ["unit-1"],
  teamScopeIds: ["team-1"],
};

const baseAlert = {
  id: "alert-1",
  organizationId: "org-1",
  organizationUnitId: "unit-1",
  teamId: "team-1",
  assignedMemberUserId: "member-1",
  lifecycleState: "OPEN",
  followUpRequired: false,
  followUpStatus: null,
};

const fixedDate = new Date("2026-11-20T10:00:00.000Z");

function expectLifecycleError(callback, code) {
  assert.throws(callback, (error) => {
    assert.ok(error instanceof AlertLifecycleError);
    assert.equal(error.code, code);
    return true;
  });
}

test("authorized Team Leader can acknowledge an OPEN alert", () => {
  const result = transitionAlert(
    baseAlert,
    "ACKNOWLEDGE",
    baseActor,
    {},
    fixedDate,
  );

  assert.equal(result.state, "ACKNOWLEDGED");
  assert.equal(result.acknowledgedByUserId, "user-1");
  assert.equal(result.acknowledgedAt, fixedDate);
});

test("authorized Team Leader can resolve an acknowledged alert", () => {
  const alert = {
    ...baseAlert,
    lifecycleState: "ACKNOWLEDGED",
  };

  const result = transitionAlert(
    alert,
    "RESOLVE",
    baseActor,
    { resolutionReason: "Issue corrected" },
    fixedDate,
  );

  assert.equal(result.state, "RESOLVED");
  assert.equal(result.resolvedByUserId, "user-1");
  assert.equal(result.resolutionReason, "Issue corrected");
  assert.equal(result.resolvedAt, fixedDate);
});

test("Member cannot resolve an alert", () => {
  const member = {
    ...baseActor,
    actorId: "member-1",
    role: "MEMBER",
  };

  const alert = {
    ...baseAlert,
    lifecycleState: "ACKNOWLEDGED",
  };

  expectLifecycleError(
    () => transitionAlert(
      alert,
      "RESOLVE",
      member,
      { resolutionReason: "Completed" },
    ),
    "FORBIDDEN",
  );
});

test("actor without UPDATE permission cannot acknowledge", () => {
  const actor = {
    ...baseActor,
    permissionCodes: ["VIEW"],
  };

  expectLifecycleError(
    () => transitionAlert(baseAlert, "ACKNOWLEDGE", actor),
    "FORBIDDEN",
  );
});

test("actor cannot access an alert from another organization", () => {
  const alert = {
    ...baseAlert,
    organizationId: "other-org",
  };

  expectLifecycleError(
    () => transitionAlert(alert, "ACKNOWLEDGE", baseActor),
    "FORBIDDEN",
  );
});

test("Admin cannot access an organization unit outside assigned scope", () => {
  const admin = {
    ...baseActor,
    role: "ADMIN",
    organizationUnitScopeIds: ["unit-2"],
  };

  expectLifecycleError(
    () => transitionAlert(baseAlert, "ACKNOWLEDGE", admin),
    "FORBIDDEN",
  );
});

test("Team Leader cannot access an alert outside assigned team", () => {
  const leader = {
    ...baseActor,
    teamScopeIds: ["team-2"],
  };

  expectLifecycleError(
    () => transitionAlert(baseAlert, "ACKNOWLEDGE", leader),
    "FORBIDDEN",
  );
});

test("Member can acknowledge an alert assigned to them", () => {
  const member = {
    ...baseActor,
    actorId: "member-1",
    role: "MEMBER",
  };

  const result = transitionAlert(
    baseAlert,
    "ACKNOWLEDGE",
    member,
    {},
    fixedDate,
  );

  assert.equal(result.state, "ACKNOWLEDGED");
});

test("Member cannot acknowledge an alert assigned to another member", () => {
  const member = {
    ...baseActor,
    actorId: "member-2",
    role: "MEMBER",
  };

  expectLifecycleError(
    () => transitionAlert(baseAlert, "ACKNOWLEDGE", member),
    "FORBIDDEN",
  );
});

test("resolution reason is mandatory", () => {
  const alert = {
    ...baseAlert,
    lifecycleState: "ACKNOWLEDGED",
  };

  expectLifecycleError(
    () => transitionAlert(alert, "RESOLVE", baseActor),
    "RESOLUTION_REASON_REQUIRED",
  );
});

test("mandatory follow-up must be completed before resolution", () => {
  const alert = {
    ...baseAlert,
    lifecycleState: "ACKNOWLEDGED",
    followUpRequired: true,
    followUpStatus: "IN_PROGRESS",
  };

  expectLifecycleError(
    () => transitionAlert(
      alert,
      "RESOLVE",
      baseActor,
      { resolutionReason: "Issue corrected" },
    ),
    "FOLLOW_UP_INCOMPLETE",
  );
});

test("completed mandatory follow-up allows resolution", () => {
  const alert = {
    ...baseAlert,
    lifecycleState: "ACKNOWLEDGED",
    followUpRequired: true,
    followUpStatus: "COMPLETED",
  };

  const result = transitionAlert(
    alert,
    "RESOLVE",
    baseActor,
    { resolutionReason: "Follow-up completed" },
    fixedDate,
  );

  assert.equal(result.state, "RESOLVED");
});

test("only OPEN alerts can be acknowledged", () => {
  const alert = {
    ...baseAlert,
    lifecycleState: "ACKNOWLEDGED",
  };

  expectLifecycleError(
    () => transitionAlert(alert, "ACKNOWLEDGE", baseActor),
    "INVALID_TRANSITION",
  );
});

test("only ACKNOWLEDGED alerts can be resolved", () => {
  expectLifecycleError(
    () => transitionAlert(
      baseAlert,
      "RESOLVE",
      baseActor,
      { resolutionReason: "Completed" },
    ),
    "INVALID_TRANSITION",
  );
});
