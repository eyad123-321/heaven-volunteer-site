/**
 * HEAVEN backend smoke tests.
 *
 * Runs the real server in a child process against a throwaway DATA_DIR so no
 * local data is touched, then exercises the public and admin endpoints.
 *
 *   npm test
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ADMIN_PASSWORD = 'smoke-test-password';
let child;
let baseUrl;
let dataDir;

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(`${url}/healthz`);
      if (res.ok) return;
    } catch (_) {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Server did not start at ${url}`);
}

async function api(pathname, options = {}) {
  const res = await fetch(`${baseUrl}${pathname}`, options);
  let body = null;
  try {
    body = await res.json();
  } catch (_) {
    body = null;
  }
  return { status: res.status, body };
}

const jsonPost = (payload, headers = {}) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(payload)
});

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'heaven-smoke-'));
  const port = await freePort();
  baseUrl = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      DATA_DIR: dataDir,
      SITE_URL: baseUrl,
      ADMIN_PASSWORD,
      GMAIL_USER: '',
      GMAIL_APP_PASSWORD: '',
      ADMIN_EMAIL: ''
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.resume();
  child.stderr.resume();
  await waitForServer(baseUrl);
});

after(async () => {
  if (child && !child.killed) {
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill();
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 3000))]);
  }
  if (dataDir) {
    try {
      fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5 });
    } catch (_) {
      /* the OS may still hold the database file briefly; the temp dir is disposable */
    }
  }
});

const interest = {
  eventId: 'initiative',
  eventTitle: 'Hospital Companion Initiative',
  name: 'Smoke Test',
  email: 'smoke.test@example.com',
  age: '30',
  city: 'Cairo',
  phone: '+20 100 000 0000',
  availability: 'Weekends',
  motivation: 'I would like to help patients feel less alone.',
  hobbies: 'Reading, chess',
  details: 'Can bring art supplies.',
  consent: 'yes'
};

let createdId;

test('health endpoint responds', async () => {
  const { status, body } = await api('/healthz');
  assert.equal(status, 200);
  assert.equal(body.ok, true);
});

test('event interest rejects an invalid email', async () => {
  const { status, body } = await api('/api/event-interest', jsonPost({ ...interest, email: 'nope' }));
  assert.equal(status, 400);
  assert.equal(body.ok, undefined);
  assert.ok(body.errors.email);
});

test('event interest accepts a valid registration', async () => {
  const { status, body } = await api('/api/event-interest', jsonPost(interest));
  assert.equal(status, 201);
  assert.equal(body.ok, true);
  assert.equal(body.registration.name, 'Smoke Test');
  assert.equal(body.registration.status, 'new');
  assert.ok(body.registration.id);
  createdId = body.registration.id;
});

test('event interest honeypot stays silent', async () => {
  const { status, body } = await api('/api/event-interest', jsonPost({ ...interest, website: 'http://spam.example' }));
  assert.equal(status, 201);
  assert.equal(body.ok, true);
  assert.equal(body.registration, null);
});

test('admin registers require the password', async () => {
  const unauthorized = await api('/api/admin/event-registers');
  assert.equal(unauthorized.status, 401);
  const authorized = await api('/api/admin/event-registers', { headers: { 'x-admin-password': ADMIN_PASSWORD } });
  assert.equal(authorized.status, 200);
  assert.equal(authorized.body.ok, true);
  assert.ok(authorized.body.registrations.some((row) => row.id === createdId));
});

test('admin register status accepts only known statuses', async () => {
  const headers = { 'x-admin-password': ADMIN_PASSWORD };
  const bad = await api(`/api/admin/event-registers/${createdId}/status`, jsonPost({ status: 'exploded' }, headers));
  assert.equal(bad.status, 400);
  const missing = await api('/api/admin/event-registers/does-not-exist/status', jsonPost({ status: 'contacted' }, headers));
  assert.equal(missing.status, 404);
  const ok = await api(`/api/admin/event-registers/${createdId}/status`, jsonPost({ status: 'contacted' }, headers));
  assert.equal(ok.status, 200);
  assert.equal(ok.body.registration.status, 'contacted');
});

test('volunteer application can be submitted', async () => {
  const { status, body } = await api('/api/applications', jsonPost({
    name: 'Smoke Applicant',
    number: '+20 100 111 2222',
    age: 24,
    email: 'smoke.applicant@example.com',
    experience: 'no',
    experienceDetails: '',
    more: 'I can help on weekends.',
    city: 'Cairo',
    availability: 'Weekends',
    hearAbout: 'A friend',
    skills: 'First aid',
    contactPreference: 'email',
    consent: 'yes',
    application_type: 1,
    eventParticipationChoice: 'yes'
  }));
  assert.equal(status, 201, JSON.stringify(body));
  assert.equal(body.ok, true);
  assert.ok(body.application.id);
});

test('admin can delete an event register', async () => {
  const headers = { 'x-admin-password': ADMIN_PASSWORD };
  const unauthorized = await api(`/api/admin/event-registers/${createdId}`, { method: 'DELETE' });
  assert.equal(unauthorized.status, 401);
  const ok = await api(`/api/admin/event-registers/${createdId}`, { method: 'DELETE', headers });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.ok, true);
  const list = await api('/api/admin/event-registers', { headers });
  assert.ok(!list.body.registrations.some((row) => row.id === createdId));
});

test('admin can delete a volunteer application', async () => {
  const headers = { 'x-admin-password': ADMIN_PASSWORD };
  const submitted = await api('/api/applications', jsonPost({
    name: 'Delete Me Applicant',
    number: '+20 100 111 2222',
    age: 25,
    email: 'delete.me@example.com',
    experience: 'no',
    experienceDetails: '',
    more: 'I can help on weekends.',
    city: 'Cairo',
    availability: 'Weekends',
    hearAbout: 'A friend',
    skills: 'First aid',
    contactPreference: 'email',
    consent: 'yes'
  }));
  assert.equal(submitted.status, 201, JSON.stringify(submitted.body));
  const id = submitted.body.application.id;
  const unauthorized = await api(`/api/admin/applications/${id}`, { method: 'DELETE' });
  assert.equal(unauthorized.status, 401);
  const ok = await api(`/api/admin/applications/${id}`, { method: 'DELETE', headers });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.ok, true);
  const list = await api('/api/admin/applications', { headers });
  assert.ok(!list.body.applications.some((row) => row.id === id));
});
