// NUWERAA API End-to-End Live Test Suite
const BASE_URL = 'http://localhost:3000/api';

async function runTests() {
  console.log('================================================================');
  console.log('       NUWERAA NESTJS BACKEND LIVE ENDPOINT TEST SUITE         ');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  [PASS] ${message}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${message}`);
      failed++;
    }
  }

  // 1. Health Probe
  console.log('[Test 1] Health Probe (Public endpoint)');
  try {
    const res = await fetch(`${BASE_URL}/health`);
    const data = await res.json();
    assert(res.status === 200, `Health returned HTTP 200`);
    assert(data.status === 'OK', `Service status is OK (received: ${data.status})`);
    assert(data.database === 'UP', `Database connectivity is UP (received: ${data.database})`);
  } catch (err) {
    assert(false, `Health probe failed: ${err.message}`);
  }

  // 2. Security Rejection Tests (Unauthorized)
  console.log('\n[Test 2] Security Rejection of Unauthenticated Requests');
  const protectedRoutes = [
    '/organizations',
    '/teams',
    '/kpis',
    '/kpis/dashboard',
    '/alerts',
    '/users/me',
    '/audit',
  ];

  for (const route of protectedRoutes) {
    try {
      const res = await fetch(`${BASE_URL}${route}`);
      assert(res.status === 401, `GET ${route} without token returned HTTP 401 Unauthorized`);
    } catch (err) {
      assert(false, `GET ${route} error: ${err.message}`);
    }
  }

  // 3. Super Admin Authentication (Developer Bootstrap)
  console.log('\n[Test 3] Super Admin Authentication');
  let superAdminToken = '';
  let superAdminOrgId = '';
  try {
    const res = await fetch(`${BASE_URL}/auth/dev-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo-super@nuweraa.local' }),
    });
    const data = await res.json();
    assert(res.status === 200, `Super Admin login returned HTTP 200`);
    assert(typeof data.access_token === 'string', `Received valid JWT access_token`);
    assert(data.user.roles.includes('SUPER_ADMIN'), `User has role SUPER_ADMIN`);
    superAdminToken = data.access_token;
    superAdminOrgId = data.user.organizationId;
  } catch (err) {
    assert(false, `Super Admin auth failed: ${err.message}`);
  }

  // 4. Authenticated Profile Probe
  console.log('\n[Test 4] User Profile Context (/users/me)');
  try {
    const res = await fetch(`${BASE_URL}/users/me`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    const data = await res.json();
    assert(res.status === 200, `Profile returned HTTP 200`);
    assert(data.user.email === 'demo-super@nuweraa.local', `Correct user email: ${data.user.email}`);
    assert(data.roles.includes('SUPER_ADMIN'), `Profile confirms SUPER_ADMIN role`);
  } catch (err) {
    assert(false, `Profile check failed: ${err.message}`);
  }

  // 5. Organizations List & Detail
  console.log('\n[Test 5] Organizations Endpoints');
  try {
    const res = await fetch(`${BASE_URL}/organizations`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    const orgs = await res.json();
    assert(res.status === 200, `GET /organizations returned HTTP 200`);
    assert(orgs.length >= 1, `Retrieved ${orgs.length} organization(s)`);
    assert(orgs[0].name === 'NUWERAA Demo Organization', `Verified org name: ${orgs[0].name}`);

    // Detail with hierarchy
    const detailRes = await fetch(`${BASE_URL}/organizations/${superAdminOrgId}`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    const detail = await detailRes.json();
    assert(detailRes.status === 200, `GET /organizations/:id returned HTTP 200`);
    assert(detail.units.length >= 1, `Organization hierarchy includes units: ${detail.units.length}`);
    assert(detail.teams.length >= 1, `Organization hierarchy includes teams: ${detail.teams.length}`);
  } catch (err) {
    assert(false, `Organizations check failed: ${err.message}`);
  }

  // 6. Teams Endpoint
  console.log('\n[Test 6] Teams Endpoint');
  try {
    const res = await fetch(`${BASE_URL}/teams`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    const teams = await res.json();
    assert(res.status === 200, `GET /teams returned HTTP 200`);
    assert(teams.length >= 1, `Retrieved ${teams.length} team(s)`);
    assert(teams[0].name === 'Service Team A', `Verified team name: ${teams[0].name}`);
  } catch (err) {
    assert(false, `Teams check failed: ${err.message}`);
  }

  // 7. KPI Definitions, Assignments & Dashboard View
  console.log('\n[Test 7] KPI Definitions, Assignments & Dashboard View');
  try {
    const resKpis = await fetch(`${BASE_URL}/kpis`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    const kpis = await resKpis.json();
    assert(resKpis.status === 200, `GET /kpis returned HTTP 200`);
    assert(kpis.length >= 1, `Retrieved ${kpis.length} KPI definition(s)`);
    assert(kpis[0].name === 'Completed Orders', `Verified KPI name: ${kpis[0].name}`);

    // Dashboard View (v_kpi_dashboard)
    const resDash = await fetch(`${BASE_URL}/kpis/dashboard`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    const dash = await resDash.json();
    assert(resDash.status === 200, `GET /kpis/dashboard returned HTTP 200`);
    assert(dash.items.length >= 1, `Dashboard view returned ${dash.items.length} live item(s)`);
    assert(dash.items[0].kpi_name === 'Completed Orders', `Dashboard row KPI name: ${dash.items[0].kpi_name}`);
    assert(dash.items[0].status === 'WARNING', `Dashboard row status: ${dash.items[0].status}`);
    assert(Number(dash.items[0].value) === 85, `Dashboard row value: ${dash.items[0].value}`);
  } catch (err) {
    assert(false, `KPI check failed: ${err.message}`);
  }

  // 8. Alerts Endpoint & Acknowledgement
  console.log('\n[Test 8] Alerts Endpoints');
  try {
    const resAlerts = await fetch(`${BASE_URL}/alerts`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    const alerts = await resAlerts.json();
    assert(resAlerts.status === 200, `GET /alerts returned HTTP 200`);
    assert(alerts.length >= 1, `Retrieved ${alerts.length} alert(s)`);
    const alertId = alerts[0].id;
    assert(['OPEN', 'ACKNOWLEDGED'].includes(alerts[0].lifecycle_state), `Alert state: ${alerts[0].lifecycle_state}`);

    // Alert detail
    const resAlertDetail = await fetch(`${BASE_URL}/alerts/${alertId}`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    const alertDetail = await resAlertDetail.json();
    assert(resAlertDetail.status === 200, `GET /alerts/:id returned HTTP 200`);
    assert(alertDetail.id === alertId, `Verified alert ID: ${alertDetail.id}`);

    // Alert Acknowledge (if open)
    if (alerts[0].lifecycle_state === 'OPEN') {
      const resAck = await fetch(`${BASE_URL}/alerts/${alertId}/acknowledge`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      const ackData = await resAck.json();
      assert(resAck.status === 200 || resAck.status === 201, `POST /alerts/:id/acknowledge succeeded`);
      assert(ackData.lifecycle_state === 'ACKNOWLEDGED', `Alert transitioned to ACKNOWLEDGED state`);
    } else {
      assert(alerts[0].lifecycle_state === 'ACKNOWLEDGED', `Alert verified in ACKNOWLEDGED state`);
    }
  } catch (err) {
    assert(false, `Alerts check failed: ${err.message}`);
  }

  // 9. Role-Based Authorization Enforcement (Member Role vs Admin Route)
  console.log('\n[Test 9] Role-Based Access Control (RBAC) Enforcement');
  try {
    // Authenticate as Demo Member
    const memberAuthRes = await fetch(`${BASE_URL}/auth/dev-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo-member@nuweraa.local' }),
    });
    const memberAuth = await memberAuthRes.json();
    const memberToken = memberAuth.access_token;
    assert(memberAuth.user.roles.includes('MEMBER'), `Member login verified (Role: MEMBER)`);

    // Member attempts to access Admin-only Audit endpoint
    const forbiddenRes = await fetch(`${BASE_URL}/audit`, {
      headers: { Authorization: `Bearer ${memberToken}` },
    });
    assert(forbiddenRes.status === 403, `GET /audit correctly rejected for Member with HTTP 403 Forbidden`);

    // Super Admin accesses Audit endpoint
    const auditRes = await fetch(`${BASE_URL}/audit`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    const auditLogs = await auditRes.json();
    assert(auditRes.status === 200, `GET /audit allowed for Super Admin with HTTP 200`);
    assert(auditLogs.length >= 1, `Audit records retrieved: ${auditLogs.length}`);
  } catch (err) {
    assert(false, `RBAC check failed: ${err.message}`);
  }

  // 10. Swagger Documentation Endpoint
  console.log('\n[Test 10] Swagger OpenAPI Documentation');
  try {
    const res = await fetch('http://localhost:3000/api/docs');
    assert(res.status === 200, `Swagger UI responds at http://localhost:3000/api/docs`);
    const html = await res.text();
    assert(html.includes('swagger-ui'), `Swagger UI HTML assets confirmed`);
  } catch (err) {
    assert(false, `Swagger check failed: ${err.message}`);
  }

  console.log('\n================================================================');
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

if (
  process.env.NODE_TEST_CONTEXT &&
  process.env.NUWERAA_RUN_LEGACY_BACKEND_E2E !== '1'
) {
  console.log(
    'Skipping live legacy API tests during node --test; run npm run test:e2e to execute them.',
  );
} else {
  runTests();
}
