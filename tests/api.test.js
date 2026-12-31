require('dotenv').config();

const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const { connectDB } = require('../backend/config/db');
const { createApp } = require('../backend/server');
const { seedDatabase } = require('../seed/seed');

function requestJson(baseUrl, method, path, { body, cookie } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const req = http.request(
      url,
      {
        method,
        headers: {
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...(cookie ? { Cookie: cookie } : {})
        }
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => { raw += chunk; });
        res.on('end', () => {
          let json = null;
          try { json = JSON.parse(raw); } catch (_e) {}
          const setCookie = res.headers['set-cookie'];
          resolve({
            status: res.statusCode,
            headers: res.headers,
            cookie: setCookie ? setCookie[0].split(';')[0] : null,
            body: json,
            raw
          });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runTests() {
  const testUri = process.env.TEST_MONGO_URI || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/corpflow_test';
  let server;

  try {
    await connectDB(testUri);
    await seedDatabase({ reset: true, closeConnection: false });

    const app = createApp();
    server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    let passed = 0;
    const test = async (name, fn) => {
      await fn();
      passed += 1;
      console.log(`  PASS  ${name}`);
    };

    console.log('\nRunning CorpFlow API Integration Tests...\n');

    let adminCookie;
    let emp1Cookie;
    let emp2Cookie;
    let emp1Id;
    let createdClientId;
    let createdProjectId;
    let createdTaskId;
    let createdLeaveId;
    let createdSalaryId;

    await test('Health endpoint responds 200', async () => {
      const res = await requestJson(baseUrl, 'GET', '/api/health');
      assert.equal(res.status, 200);
      assert.equal(res.body.status, 'ok');
    });

    await test('Unauthenticated access to /api/clients returns 401', async () => {
      const res = await requestJson(baseUrl, 'GET', '/api/clients');
      assert.equal(res.status, 401);
    });

    await test('Admin login sets httpOnly SameSite cookie', async () => {
      const res = await requestJson(baseUrl, 'POST', '/api/auth/login', {
        body: { email: 'admin@corpflow.com', password: process.env.SEED_ADMIN_PASSWORD || 'Admin@123' }
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.user.role, 'admin');
      assert.equal(res.body.user.passwordHash, undefined);
      const rawSetCookie = res.headers['set-cookie'][0];
      assert.match(rawSetCookie, /HttpOnly/i);
      assert.match(rawSetCookie, /SameSite=Lax/i);
      adminCookie = res.cookie;
    });

    await test('Employee 1 & 2 login succeeds', async () => {
      const r1 = await requestJson(baseUrl, 'POST', '/api/auth/login', {
        body: { email: 'priya.sharma@corpflow.com', password: process.env.SEED_EMP1_PASSWORD || 'Employee@123' }
      });
      const r2 = await requestJson(baseUrl, 'POST', '/api/auth/login', {
        body: { email: 'rohan.verma@corpflow.com', password: process.env.SEED_EMP2_PASSWORD || 'Employee@123' }
      });
      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      emp1Cookie = r1.cookie;
      emp2Cookie = r2.cookie;
      emp1Id = r1.body.user._id;
    });

    await test('RBAC: Employee blocked from admin dashboard & employee creation', async () => {
      const d = await requestJson(baseUrl, 'GET', '/api/dashboard/admin', { cookie: emp1Cookie });
      assert.equal(d.status, 403);
      const c = await requestJson(baseUrl, 'POST', '/api/employees', {
        cookie: emp1Cookie,
        body: { name: 'Hacker', email: 'h@x.com', password: 'Password123', department: 'IT', designation: 'Dev', basicSalary: 1000 }
      });
      assert.equal(c.status, 403);
    });

    await test('CRM CRUD by Admin works and Employee sees only assigned clients', async () => {
      const createRes = await requestJson(baseUrl, 'POST', '/api/clients', {
        cookie: adminCookie,
        body: {
          name: 'Test Client',
          email: 'contact@testco.com',
          phone: '+1 555-9000',
          company: 'TestCo Labs',
          projectDetails: 'API Integration',
          status: 'Active',
          assignedTo: emp1Id
        }
      });
      assert.equal(createRes.status, 201);
      createdClientId = createRes.body.data._id;

      const emp1Clients = await requestJson(baseUrl, 'GET', '/api/clients', { cookie: emp1Cookie });
      const emp2Clients = await requestJson(baseUrl, 'GET', '/api/clients', { cookie: emp2Cookie });
      assert.ok(emp1Clients.body.data.some((c) => c._id === createdClientId));
      assert.ok(!emp2Clients.body.data.some((c) => c._id === createdClientId));

      const forbidden = await requestJson(baseUrl, 'GET', `/api/clients/${createdClientId}`, { cookie: emp2Cookie });
      assert.equal(forbidden.status, 403);
    });

    await test('Projects CRUD linked to client works', async () => {
      const pRes = await requestJson(baseUrl, 'POST', '/api/projects', {
        cookie: adminCookie,
        body: {
          name: 'TestCo API Build',
          client: createdClientId,
          status: 'In Progress',
          startDate: new Date().toISOString().slice(0, 10),
          budget: 15000,
          assignedEmployees: [emp1Id]
        }
      });
      assert.equal(pRes.status, 201);
      createdProjectId = pRes.body.data._id;
      assert.equal(pRes.body.data.client._id, createdClientId);
    });

    await test('Salary formula (Basic + Allowances - Deductions) is enforced server-side', async () => {
      const salRes = await requestJson(baseUrl, 'POST', '/api/salaries', {
        cookie: adminCookie,
        body: {
          employee: emp1Id,
          month: 1,
          year: 2027,
          basicSalary: 5000,
          allowances: 1200,
          deductions: 450,
          status: 'Paid'
        }
      });
      assert.equal(salRes.status, 201);
      assert.equal(salRes.body.data.netSalary, 5750);
      createdSalaryId = salRes.body.data._id;

      // Employee 2 cannot view Employee 1's payslip
      const deny = await requestJson(baseUrl, 'GET', `/api/salaries/${createdSalaryId}`, { cookie: emp2Cookie });
      assert.equal(deny.status, 403);
    });

    await test('Leave request + Admin approval triggers notification to employee', async () => {
      const lv = await requestJson(baseUrl, 'POST', '/api/leaves', {
        cookie: emp1Cookie,
        body: {
          type: 'Sick',
          startDate: '2027-02-01',
          endDate: '2027-02-02',
          reason: 'Dental procedure'
        }
      });
      assert.equal(lv.status, 201);
      createdLeaveId = lv.body.data._id;

      const dec = await requestJson(baseUrl, 'PATCH', `/api/leaves/${createdLeaveId}/decision`, {
        cookie: adminCookie,
        body: { status: 'Approved', adminNote: 'Get well soon' }
      });
      assert.equal(dec.status, 200);
      assert.equal(dec.body.data.status, 'Approved');

      const notifs = await requestJson(baseUrl, 'GET', '/api/notifications', { cookie: emp1Cookie });
      assert.ok(notifs.body.data.some((n) => n.type === 'leave_approved' && String(n.relatedId) === String(createdLeaveId)));
    });

    await test('Task assigned within 24h triggers both task_assigned and deadline_reminder alerts', async () => {
      const dueIn12h = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
      const tRes = await requestJson(baseUrl, 'POST', '/api/tasks', {
        cookie: adminCookie,
        body: {
          title: 'Urgent Verification Task',
          assignedTo: emp1Id,
          project: createdProjectId,
          priority: 'Urgent',
          deadline: dueIn12h
        }
      });
      assert.equal(tRes.status, 201);
      createdTaskId = tRes.body.data._id;

      const notifs = await requestJson(baseUrl, 'GET', '/api/notifications', { cookie: emp1Cookie });
      assert.ok(notifs.body.data.some((n) => n.type === 'task_assigned' && String(n.relatedId) === String(createdTaskId)));
      assert.ok(notifs.body.data.some((n) => n.type === 'deadline_reminder' && String(n.relatedId) === String(createdTaskId)));

      // Employee 1 can update status; Employee 2 is forbidden
      const deny = await requestJson(baseUrl, 'PATCH', `/api/tasks/${createdTaskId}/status`, {
        cookie: emp2Cookie,
        body: { status: 'Completed' }
      });
      assert.equal(deny.status, 403);

      const ok = await requestJson(baseUrl, 'PATCH', `/api/tasks/${createdTaskId}/status`, {
        cookie: emp1Cookie,
        body: { status: 'Completed' }
      });
      assert.equal(ok.status, 200);
      assert.equal(ok.body.data.status, 'Completed');
    });

    await test('Cleanup test records works', async () => {
      assert.equal((await requestJson(baseUrl, 'DELETE', `/api/tasks/${createdTaskId}`, { cookie: adminCookie })).status, 200);
      assert.equal((await requestJson(baseUrl, 'DELETE', `/api/projects/${createdProjectId}`, { cookie: adminCookie })).status, 200);
      assert.equal((await requestJson(baseUrl, 'DELETE', `/api/clients/${createdClientId}`, { cookie: adminCookie })).status, 200);
      assert.equal((await requestJson(baseUrl, 'DELETE', `/api/salaries/${createdSalaryId}`, { cookie: adminCookie })).status, 200);
      assert.equal((await requestJson(baseUrl, 'DELETE', `/api/leaves/${createdLeaveId}`, { cookie: adminCookie })).status, 200);
    });

    console.log(`\nAll ${passed} integration tests passed!\n`);
  } finally {
    if (server) server.close();
    await mongoose.disconnect().catch(() => {});
  }
}

runTests().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
