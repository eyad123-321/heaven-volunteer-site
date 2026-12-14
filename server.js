/* ==========================================================================
   HEAVEN — Enhanced Express + SQLite Backend
   ========================================================================== */
require('dotenv').config();
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { DatabaseSync } = require('node:sqlite');

const app = express();
app.set('trust proxy', 1);
app.use(express.json());
const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const ADMIN_WHATSAPP_NUMBER = (process.env.ADMIN_WHATSAPP_NUMBER || '201223572301').replace(/\D/g, '');
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'eyad.mostafa.marzok@gmail.com';
const GMAIL_USER = process.env.GMAIL_USER || '';
const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD || '';
const SITE_URL = process.env.SITE_URL || `http://localhost:${PORT}`;
const FROM_EMAIL = process.env.FROM_EMAIL || GMAIL_USER || '"HEAVEN" <noreply@heaven.local>';

const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'heaven.db');
const LEGACY_JSON = path.join(DATA_DIR, 'applications.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(DB_FILE);

// ===================== DATABASE SCHEMA =====================

// Create tables if not exist
db.exec(`
  CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    number TEXT NOT NULL,
    age INTEGER NOT NULL,
    email TEXT NOT NULL,
    experience TEXT NOT NULL,
    experienceDetails TEXT NOT NULL DEFAULT '',
    more TEXT NOT NULL DEFAULT '',
    application_type TEXT NOT NULL DEFAULT 'community',  -- 'community' | 'volunteer'
    city TEXT NOT NULL DEFAULT '',
    availability TEXT NOT NULL DEFAULT '',
    hearAbout TEXT NOT NULL DEFAULT '',
    skills TEXT NOT NULL DEFAULT '',
    past TEXT NOT NULL DEFAULT '',
    talents TEXT NOT NULL DEFAULT '',
    contactPreference TEXT NOT NULL DEFAULT '',
    consent TEXT NOT NULL DEFAULT 'yes',
    status TEXT NOT NULL DEFAULT 'pending',
    submittedAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    acceptedAt TEXT,
    rejectedAt TEXT,
    acceptanceEmailSentAt TEXT,
    acceptanceEmailError TEXT,
    rejectionEmailSentAt TEXT,
    rejectionEmailError TEXT,
    eventParticipationEnabled TEXT NOT NULL DEFAULT '',
    eventParticipationChoice TEXT NOT NULL DEFAULT '',
    eventId TEXT NOT NULL DEFAULT '',
    eventInterest TEXT NOT NULL DEFAULT '',
    eventAvailability TEXT NOT NULL DEFAULT '',
    eventResponseDetails TEXT NOT NULL DEFAULT '',
    adminNotes TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX IF NOT EXISTS idx_applications_submittedAt ON applications(submittedAt DESC);
  CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
`);

// Settings table
db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '',
    updatedAt TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    date TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft',
    imageUrl TEXT NOT NULL DEFAULT '',
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS event_registrations (
    id TEXT PRIMARY KEY,
    eventId TEXT NOT NULL DEFAULT '',
    eventTitle TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    motivation TEXT NOT NULL DEFAULT '',
    hobbies TEXT NOT NULL DEFAULT '',
    details TEXT NOT NULL DEFAULT '',
    age TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    availability TEXT NOT NULL DEFAULT '',
    consent TEXT NOT NULL DEFAULT 'yes',
    status TEXT NOT NULL DEFAULT 'new',
    submittedAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ratings (
    id TEXT PRIMARY KEY,
    clientId TEXT NOT NULL DEFAULT '',
    rating INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    page TEXT NOT NULL DEFAULT '',
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_ratings_clientId ON ratings(clientId) WHERE clientId <> '';
`);

// Older local databases may already hold an event_registrations table with a
// narrower shape. Add the missing columns in place instead of dropping data.
function migrateEventRegistrations() {
  const columns = new Set(
    db.prepare('PRAGMA table_info(event_registrations)').all().map((column) => column.name)
  );
  const additions = [
    ['eventId', "TEXT NOT NULL DEFAULT ''"],
    ['eventTitle', "TEXT NOT NULL DEFAULT ''"],
    ['name', "TEXT NOT NULL DEFAULT ''"],
    ['email', "TEXT NOT NULL DEFAULT ''"],
    ['motivation', "TEXT NOT NULL DEFAULT ''"],
    ['hobbies', "TEXT NOT NULL DEFAULT ''"],
    ['details', "TEXT NOT NULL DEFAULT ''"],
    ['age', "TEXT NOT NULL DEFAULT ''"],
    ['city', "TEXT NOT NULL DEFAULT ''"],
    ['phone', "TEXT NOT NULL DEFAULT ''"],
    ['availability', "TEXT NOT NULL DEFAULT ''"],
    ['consent', "TEXT NOT NULL DEFAULT 'yes'"],
    ['status', "TEXT NOT NULL DEFAULT 'new'"],
    ['submittedAt', "TEXT NOT NULL DEFAULT ''"],
    ['updatedAt', "TEXT NOT NULL DEFAULT ''"]
  ];
  additions.forEach(([name, definition]) => {
    if (!columns.has(name)) db.exec(`ALTER TABLE event_registrations ADD COLUMN ${name} ${definition}`);
  });

  const next = new Set(
    db.prepare('PRAGMA table_info(event_registrations)').all().map((column) => column.name)
  );
  if (next.has('createdAt')) {
    db.exec(`UPDATE event_registrations
      SET submittedAt = createdAt
      WHERE (submittedAt IS NULL OR submittedAt = '') AND createdAt IS NOT NULL`);
  }
  db.exec(`UPDATE event_registrations SET submittedAt = updatedAt
    WHERE (submittedAt IS NULL OR submittedAt = '') AND updatedAt IS NOT NULL`);

  db.exec('CREATE INDEX IF NOT EXISTS idx_event_registrations_submittedAt ON event_registrations(submittedAt DESC)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_event_registrations_status ON event_registrations(status)');
}

migrateEventRegistrations();

// Some local databases keep legacy columns (page, createdAt) that the current
// form does not collect. They are filled with harmless defaults on insert so
// the NOT NULL constraints stay satisfied.
const EVENT_REGISTER_COLUMNS = new Set(
  db.prepare('PRAGMA table_info(event_registrations)').all().map((column) => column.name)
);

// Initialize defaults
function initDefaults() {
  if (!db.prepare('SELECT 1 FROM settings WHERE key = ?').get('eventMode')) {
    const DEFAULT_EVENT_MODE = {
      enabled: false,
      title: 'Hospital Companion Initiative',
      description: 'Spend time with patients, offer companionship and help create positive moments during approved hospital visits.',
      intro: 'Beyond growing together, we believe in helping others have a better life. Join us in creating meaningful moments for people who need support.',
      initiativeId: ''
    };
    const serialized = JSON.stringify(DEFAULT_EVENT_MODE);
    db.prepare(`INSERT INTO settings (key, value, updatedAt) VALUES (?, ?, ?)`)
      .run('eventMode', serialized, new Date().toISOString());
  }
  if (!db.prepare('SELECT 1 FROM settings WHERE key = ?').get('content')) {
    const CONTENT_KEYS = [
      'heroTitle', 'heroLead', 'philosophyTitle', 'philosophyLead',
      'opportunitiesTitle', 'opportunitiesLead', 'impactTitle', 'impactLead',
      'joinTitle', 'joinLead', 'contactEmail'
    ];
    const defaultContent = {};
    CONTENT_KEYS.forEach(key => { defaultContent[key] = ''; });
    db.prepare(`INSERT INTO settings (key, value, updatedAt) VALUES (?, ?, ?)`)
      .run('content', JSON.stringify(defaultContent), new Date().toISOString());
  }
  if (!db.prepare('SELECT 1 FROM events WHERE id = ?').get('initiative')) {
    db.prepare(`INSERT INTO events (id, title, description, location, date, status, imageUrl, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?,?)`)
      .run('initiative', 'Hospital Companion Initiative', 'Spend time with patients, offer companionship and help create positive moments during approved hospital visits.', 'Hospital', 'Ongoing', 'published', '', new Date().toISOString(), new Date().toISOString());
  }
}

initDefaults();

// ===================== UTILITIES =====================

function getSetting(key, fallback = '') {
  const row = db.prepare('SELECT key, value, updatedAt FROM settings WHERE key = ?').get(key);
  if (row) return row;
  const value = typeof fallback === 'string' ? fallback : JSON.stringify(fallback);
  return { key, value, updatedAt: '' };
}

function setSetting(key, value) {
  const serialized = typeof value === 'string' ? value : JSON.stringify(value);
  db.prepare(`
    INSERT INTO settings (key, value, updatedAt) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt
  `).run(key, serialized, new Date().toISOString());
}

function escapeHtml(str = '') {
  return String(str ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function clean(v) { return typeof v === 'string' ? v.trim() : ''; }

function formatDetails(app) {
  return [
    `HEAVEN Volunteer Application`,
    `Name: ${app.name}`,
    `Number: ${app.number}`,
    `Age: ${app.age}`,
    `Email: ${app.email}`,
    `City / area: ${app.city || '-'}`,
    `Availability: ${app.availability || '-'}`,
    `Preferred contact: ${app.contactPreference || '-'}`,
    `Skills: ${app.skills || '-'}`,
    `Heard about us: ${app.hearAbout || '-'}`,
    `Experience: ${app.experience === 'yes' ? 'Yes' : 'No'}`,
    `Experience details: ${app.experience === 'yes' ? (app.experienceDetails || '-') : '-'}`,
    `About them: ${app.more || '-'}`,
    `Submitted: ${app.submittedAt}`,
    `Status: ${app.status}`,
    `ID: ${app.id}`
  ].join('\n');
}

function validatePayload(body) {
  const errors = {};
  const name = clean(body.name);
  const number = clean(body.number);
  const ageRaw = clean(String(body.age ?? ''));
  const email = clean(body.email).toLowerCase();
  const experience = clean(body.experience);
  const experienceDetails = clean(body.experienceDetails);
  const more = clean(body.more);
  const city = clean(body.city);
  const availability = clean(body.availability);
  const hearAbout = clean(body.hearAbout);
  const contactPreference = clean(body.contactPreference);
  const consent = clean(body.consent);

  // Age validation
  let age = 0;
  if (!ageRaw) errors.age = 'Age is required.';
  else if (!Number.isInteger(age = Number(ageRaw)) || age < 10 || age > 100) errors.age = 'Age must be 10-100.';
  const applicationTypeRaw = body.application_type;
  if (applicationTypeRaw !== undefined && applicationTypeRaw !== null && String(applicationTypeRaw) !== ''
    && Number(applicationTypeRaw) !== 1 && Number(applicationTypeRaw) !== 2) {
    errors.application_type = 'Invalid application type.';
  }

  if (!name) errors.name = 'Name is required.';
  if (!number) errors.number = 'Number is required.';
  else if (!/^[0-9+\-\s()]{7,20}$/.test(number)) errors.number = 'Invalid number.';
  if (!email) errors.email = 'Email is required.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Invalid email.';
  if (!city) errors.city = 'City or area is required.';
  if (!availability) errors.availability = 'Availability is required.';
  if (!['yes', 'no'].includes(experience)) errors.experience = 'Experience is required.';
  if (experience === 'yes' && !experienceDetails) errors.experienceDetails = 'Experience details required.';
  if (consent !== 'yes') errors.consent = 'Consent is required.';
  if (body.eventParticipationChoice && !['yes', 'no'].includes(body.eventParticipationChoice)) errors.eventParticipationChoice = 'Event participation choice required.';

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    data: {
      name, number, age, email, experience, experienceDetails,
      more, city, availability, hearAbout,
      skills: Array.isArray(body.skills) ? body.skills.map(c => String(c)).filter(Boolean).join(', ') : (body.skills ? String(body.skills).split(',').map(s => s.trim()).filter(Boolean).join(', ') : ''),
      contactPreference,
      consent,
      eventParticipationChoice: clean(body.eventParticipationChoice),
      applicationType: String(body.application_type || '').trim() || 'community'
    }
  };
}

function validateEventInterest(body) {
  const input = body && typeof body === 'object' ? body : {};
  const one = (value) => clean(value);
  const data = {
    eventId: one(input.eventId).slice(0, 80),
    eventTitle: one(input.eventTitle).slice(0, 140),
    name: one(input.name).slice(0, 120),
    email: one(input.email).toLowerCase().slice(0, 160),
    motivation: one(input.motivation).slice(0, 1200),
    hobbies: one(input.hobbies).slice(0, 600),
    details: one(input.details).slice(0, 800),
    age: one(String(input.age ?? '')).slice(0, 3),
    city: one(input.city).slice(0, 120),
    phone: one(input.phone).slice(0, 24),
    availability: one(input.availability).slice(0, 80),
    consent: one(input.consent)
  };
  const errors = {};
  if (!data.name) errors.name = 'Please tell us your name.';
  if (!data.email) errors.email = 'Please add your email.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.email = 'Please check the email address.';
  if (data.age && (!/^\d{1,3}$/.test(data.age) || Number(data.age) < 10 || Number(data.age) > 100)) {
    errors.age = 'Age should be between 10 and 100.';
  }
  if (data.phone && !/^[0-9+\-\s()]{7,24}$/.test(data.phone)) errors.phone = 'Please check the phone number.';
  if (!data.motivation) errors.motivation = 'Tell us in a sentence why you would like to attend.';
  else if (data.motivation.length < 12) errors.motivation = 'A little more detail helps us plan.';
  if (data.consent !== 'yes') errors.consent = 'Please confirm we may contact you.';
  return { ok: Object.keys(errors).length === 0, errors, data };
}

function adminPasswordConfigured() {
  if (ADMIN_PASSWORD) return true;
  const override = getSetting('adminPasswordHash', '').value;
  return !!(override && override.includes(':'));
}

function verifyAdminPassword(pass) {
  const overrideRow = getSetting('adminPasswordHash', '');
  const override = overrideRow.value;
  if (override && override.includes(':')) {
    const [salt, expected] = override.split(':');
    const actual = crypto.scryptSync(String(pass || ''), salt, 32).toString('hex');
    return actual.length === expected.length && crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
  }
  if (!ADMIN_PASSWORD) return false; // fail closed: the admin API never opens without a password
  const given = Buffer.from(String(pass || ''));
  const expectedBuf = Buffer.from(ADMIN_PASSWORD);
  return given.length === expectedBuf.length && crypto.timingSafeEqual(given, expectedBuf);
}

function auth(req, res, next) {
  if (!adminPasswordConfigured()) {
    return res.status(503).json({ error: 'Admin password is not configured on the server. Set ADMIN_PASSWORD to use the admin API.' });
  }
  const pass = req.header('x-admin-password') || '';
  if (!verifyAdminPassword(pass)) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

// ===================== MAILER =====================

function getMailer() {
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD) return null;
  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD }
  });
}

function emailShell(preheader, content) {
  return `<div style="margin:0;padding:0;background:#f4f6f8;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(preheader)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f8;padding:32px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 12px 34px rgba(7,26,50,0.08);font-family:Arial,Helvetica,sans-serif;color:#0b2035;">
          <tr><td style="background:#071a32;padding:30px 34px;text-align:center;">
            <img src="https://eyad123-321.github.io/heaven-volunteer-site/assets/logo.jpg" alt="HEAVEN" width="72" height="72" style="width:72px;height:72px;border-radius:50%;border:3px solid #f2c46b;display:block;margin:0 auto 12px;">
            <div style="color:#ffffff;font-family:Georgia,serif;font-size:24px;letter-spacing:2px;">HEAVEN</div>
            <div style="color:#f2c46b;font-size:11px;letter-spacing:2px;text-transform:uppercase;margin-top:4px;">Volunteer Family</div>
          </td></tr>
          <tr><td style="padding:34px;line-height:1.75;font-size:15px;">${content}</td></tr>
          <tr><td style="background:#071a32;padding:22px 34px;text-align:center;color:rgba(255,255,255,0.6);font-size:12px;line-height:1.7;">
            With love,<br><strong style="color:#f2c46b;font-size:14px;">The HEAVEN Team</strong>
            <div style="margin-top:12px;font-size:11px;">Questions? Message us on WhatsApp: <a href="https://wa.me/201223572301" style="color:#4fb3ee;text-decoration:none;">01223572301</a></div>
            <div style="margin-top:4px;font-size:10px;color:rgba(255,255,255,0.32);">Small acts of kindness. Big moments of happiness.</div>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </div>`;
}

function sendAcceptanceEmail(app) {
  const name = clean(app.name) || 'there';
  const subject = 'Welcome to the HEAVEN family 💙';
  const text = [
    `Dear ${name},`, '',
    'Thank you for applying to volunteer with HEAVEN. We read your application with care, and we are delighted to tell you that you have been accepted into our volunteer family.', '',
    'What happens next:',
    `1. We will contact you on ${app.number || 'your number'} through your preferred method (${app.contactPreference || 'the method you chose'}) to introduce ourselves and answer any questions.`,
    '2. Together, we will find the role and visit times that fit your availability and the kind of help you feel drawn to.',
    '3. Before your first visit, we will share all the details you need — where to go, who to meet and what to expect.', '',
    'A small reminder: you do not need to be perfect. Bring your kindness, your patience and an open heart — that is more than enough.', '',
    'If you have any questions before we speak, message us on WhatsApp: 01223572301.', '',
    'With love,', 'The HEAVEN Team'
  ].join('\n');

  const contentHtml = `<p style="margin:0 0 18px;font-size:16px;color:#071a32;font-weight:700;">Welcome to the family, ${escapeHtml(name)} 💙</p>
    <p style="margin:0 0 16px;">Thank you for applying to volunteer with HEAVEN. We read your application with care, and we are <strong>delighted to tell you that you have been accepted</strong> into our volunteer family.</p>
    <div style="background:#fff8ea;border:1px solid #f2c46b;border-radius:10px;padding:14px 16px;margin:0 0 22px;color:#7a5a15;font-size:13px;">✨ Your kindness is exactly what the people we visit need most.</div>
    <h3 style="color:#071a32;font-size:15px;margin:0 0 12px;">What happens next</h3>
    ${stepHtml(1, 'We will contact you', `On ${clean(app.number || 'your number')} via ${clean(app.contactPreference || 'your preferred method')}, to introduce ourselves and answer anything on your mind.`)}
    ${stepHtml(2, 'We will find your fit', 'Together we will choose a role and visit times that respect your availability and the kind of help you enjoy.')}
    ${stepHtml(3, 'Your first visit', 'We will send you everything you need — location, who to meet and what to expect — so you can arrive with confidence.')}
    <p style="margin:22px 0 0;color:#35506a;font-size:13px;">A small reminder: you do not need to be perfect. Bring your kindness, your patience and an open heart — that is more than enough.</p>
    <p style="margin:16px 0 0;color:#35506a;font-size:13px;">Questions before we speak? Message us on WhatsApp: <a href="https://wa.me/201223572301" style="color:#2479c9;text-decoration:none;">01223572301</a>.</p>`;

  return { subject, text, html: emailShell('You are in — welcome to the HEAVEN family.', contentHtml) };
}

function sendRejectionEmail(app) {
  const name = clean(app.name) || 'there';
  const subject = 'An update on your HEAVEN volunteer application';
  const text = [
    `Dear ${name},`, '',
    'Thank you for taking the time to apply to volunteer with HEAVEN. We genuinely read every application with care, and we want to be honest and respectful with you about our decision.', '',
    'Unfortunately, we are not able to offer you a place in the team at this time. This is not a judgement of your character or your kindness. It usually comes down to practical limits — the number of volunteers we can currently coordinate, timing, or the specific roles available right now.', '',
    'Please know that this does not erase the value of what you offered. A kind heart is always welcome in our wider community, and circumstances can change. We would be glad for you to apply again in the future or simply stay in touch.', '',
    'If you would like to ask anything, or if you would like us to keep you in mind for a future opening, message us on WhatsApp: 01223572301. We read every message.', '',
    'Thank you again for your generosity and for wanting to make someone smile.', '',
    'With love,', 'The HEAVEN Team'
  ].join('\n');

  const contentHtml = `<p style="margin:0 0 18px;font-size:16px;color:#071a32;font-weight:700;">Dear ${escapeHtml(name)},</p>
    <p style="margin:0 0 16px;">Thank you for taking the time to apply to volunteer with HEAVEN. We genuinely read every application with care, and we want to be honest and respectful with you about our decision.</p>
    <div style="background:#f7f9fc;border-left:3px solid #6a8095;border-radius:8px;padding:16px 18px;margin:0 0 20px;">
      <strong style="color:#071a32;font-size:14px;">Unfortunately, we are not able to offer you a place at this time.</strong>
      <div style="color:#35506a;font-size:13px;margin-top:6px;">This is not a judgement of your character or your kindness. It usually comes down to practical limits — team capacity, timing, or the specific roles available right now.</div>
    </div>
    <p style="margin:0 0 14px;">Please know that this does not erase the value of what you offered. A kind heart is always welcome in our wider community, and circumstances can change. We would be glad for you to apply again in the future.</p>
    <h3 style="color:#071a32;font-size:15px;margin:20px 0 12px;">If you would like to stay in touch</h3>
    ${stepHtml(1, 'Message us on WhatsApp', 'Ask us anything, or let us know you would like to be considered for a future opening: 01223572301.')}
    ${stepHtml(2, 'Apply again anytime', 'When your circumstances or availability change, we would be happy to read a new application from you.')}
    <p style="margin:22px 0 0;color:#35506a;font-size:13px;">Thank you again for your generosity and for wanting to make someone smile.</p>`;

  return { subject, text, html: emailShell('Thank you for applying — an update from HEAVEN.', contentHtml) };
}

function stepHtml(num, title, text) {
  return `<div style="margin:0 0 14px;padding:14px 16px;background:#f7f9fc;border-left:3px solid #2479c9;border-radius:8px;">
    <div style="font-weight:700;color:#071a32;font-size:14px;">${num}. ${escapeHtml(title)}</div>
    <div style="color:#35506a;font-size:13px;margin-top:4px;">${escapeHtml(text)}</div>
  </div>`;
}

function getMailerAndSend(app, subject, html, text) {
  const mailer = getMailer();
  if (!mailer) throw new Error('Gmail is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in .env.');
  return mailer.sendMail({
    from: FROM_EMAIL,
    to: app.email,
    subject,
    text,
    html
  });
}

// ===================== API ROUTES =====================

// Health
app.get('/healthz', (_req, res) => res.json({ ok: true }));

// Serve static
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

// CORS for API from same origin
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-admin-password');
  next();
});

// Rate limit for submissions
const submitHits = new Map();
const SUBMIT_WINDOW_MS = 10 * 60 * 1000;
const SUBMIT_MAX_KEYS = 5000;

function submitKey(req) {
  // req.ip honours the trust-proxy setting and is not client-controlled.
  return String(req.ip || req.socket.remoteAddress || 'unknown');
}

function pruneSubmitHits(now) {
  if (submitHits.size <= SUBMIT_MAX_KEYS) return;
  for (const [key, stamps] of submitHits) {
    const fresh = stamps.filter(t => now - t < SUBMIT_WINDOW_MS);
    if (fresh.length) submitHits.set(key, fresh);
    else submitHits.delete(key);
  }
}

function rateLimitSubmit(req, res, next) {
  const key = submitKey(req);
  const now = Date.now();
  const fresh = (submitHits.get(key) || []).filter(t => now - t < SUBMIT_WINDOW_MS);
  if (fresh.length >= 8) return res.status(429).json({ error: 'Too many submissions. Please try again later.' });
  fresh.push(now);
  submitHits.set(key, fresh);
  pruneSubmitHits(now);
  next();
}

// Submit application
app.post('/api/applications', rateLimitSubmit, (req, res) => {
  const v = validatePayload(req.body);
  if (!v.ok) return res.status(400).json({ error: 'Validation failed', errors: v.errors });

  const now = new Date().toISOString();
  const appId = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');

  const application = {
    id: appId,
    ...v.data,
    application_type: v.data.applicationType || 'community',
    status: 'pending',
    submittedAt: now,
    updatedAt: now,
    acceptedAt: null,
    rejectedAt: null,
    acceptanceEmailSentAt: null,
    acceptanceEmailError: null,
    rejectionEmailSentAt: null,
    rejectionEmailError: null,
    adminNotes: ''
  };

  db.prepare(`INSERT INTO applications
    (id,name,number,age,email,experience,experienceDetails,more,application_type,city,availability,hearAbout,skills,contactPreference,consent,status,submittedAt,updatedAt,acceptedAt,rejectedAt,acceptanceEmailSentAt,acceptanceEmailError,rejectionEmailSentAt,rejectionEmailError,eventParticipationEnabled,eventParticipationChoice,eventId,eventInterest,eventAvailability,eventResponseDetails,adminNotes)
    VALUES (@id,@name,@number,@age,@email,@experience,@experienceDetails,@more,@application_type,@city,@availability,@hearAbout,@skills,@contactPreference,@consent,@status,@submittedAt,@updatedAt,@acceptedAt,@rejectedAt,@acceptanceEmailSentAt,@acceptanceEmailError,@rejectionEmailSentAt,@rejectionEmailError,@eventParticipationEnabled,@eventParticipationChoice,@eventId,@eventInterest,@eventAvailability,@eventResponseDetails,@adminNotes)`)
  .run({
    id: appId,
    name: v.data.name,
    number: v.data.number,
    age: v.data.age,
    email: v.data.email,
    experience: v.data.experience,
    experienceDetails: v.data.experienceDetails,
    more: v.data.more,
    application_type: v.data.applicationType || 'community',
    city: v.data.city,
    availability: v.data.availability,
    hearAbout: v.data.hearAbout,
    skills: v.data.skills,
    contactPreference: v.data.contactPreference,
    consent: v.data.consent,
    status: 'pending',
    submittedAt: now,
    updatedAt: now,
    acceptedAt: null,
    rejectedAt: null,
    acceptanceEmailSentAt: null,
    acceptanceEmailError: null,
    rejectionEmailSentAt: null,
    rejectionEmailError: null,
    eventParticipationEnabled: v.data.eventParticipationChoice || '',
    eventParticipationChoice: v.data.eventParticipationChoice || '',
    eventId: '',
    eventInterest: v.data.eventParticipationChoice === 'yes' ? '' : '',
    eventAvailability: v.data.eventParticipationChoice === 'yes' ? '' : '',
    eventResponseDetails: v.data.eventParticipationChoice === 'yes' ? '' : '',
    adminNotes: ''
  });

  // Generate WhatsApp notify link
  const waText = encodeURIComponent(formatDetails(application) + '\n\nPlease confirm or reject this volunteer in the HEAVEN admin dashboard.');
  const waLink = `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${waText}`;

  console.log('\n=== NEW HEAVEN APPLICATION ===');
  console.log(formatDetails(application));
  console.log('WhatsApp notify link:', waLink);
  console.log('Admin dashboard:', `${SITE_URL}/admin.html`);
  console.log('==============================\n');

  res.status(201).json({
    ok: true,
    application,
    notify: {
      whatsappNumber: ADMIN_WHATSAPP_NUMBER,
      whatsappLink: waLink,
      adminEmail: ADMIN_EMAIL
    }
  });
});

// Submit an expression of interest for the current event
app.post('/api/event-interest', rateLimitSubmit, (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  // Silent honeypot: bots that fill the hidden field get a normal-looking reply.
  if (clean(body.website)) return res.status(201).json({ ok: true, registration: null });

  const v = validateEventInterest(body);
  if (!v.ok) return res.status(400).json({ error: 'Please review the highlighted fields.', errors: v.errors });

  const now = new Date().toISOString();
  const id = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
  const registration = {
    id,
    ...v.data,
    status: 'new',
    submittedAt: now,
    updatedAt: now
  };
  const insertColumns = [
    'id', 'eventId', 'eventTitle', 'name', 'email', 'motivation', 'hobbies',
    'details', 'age', 'city', 'phone', 'availability', 'consent', 'status',
    'submittedAt', 'updatedAt'
  ];
  if (EVENT_REGISTER_COLUMNS.has('page')) insertColumns.push('page');
  if (EVENT_REGISTER_COLUMNS.has('createdAt')) insertColumns.push('createdAt');
  const insertValues = { ...registration };
  if (EVENT_REGISTER_COLUMNS.has('page')) insertValues.page = registration.eventTitle || '';
  if (EVENT_REGISTER_COLUMNS.has('createdAt')) insertValues.createdAt = now;

  db.prepare(`INSERT INTO event_registrations
    (${insertColumns.join(',')})
    VALUES (${insertColumns.map((column) => `@${column}`).join(',')})`)
    .run(insertValues);

  const details = [
    'HEAVEN Event Interest',
    `Event: ${registration.eventTitle || registration.eventId || 'Current event'}`,
    `Name: ${registration.name}`,
    `Email: ${registration.email}`,
    registration.phone ? `Phone: ${registration.phone}` : '',
    registration.age ? `Age: ${registration.age}` : '',
    registration.city ? `City / area: ${registration.city}` : '',
    registration.availability ? `Availability: ${registration.availability}` : '',
    `Why: ${registration.motivation}`,
    registration.hobbies ? `Hobbies: ${registration.hobbies}` : '',
    registration.details ? `More: ${registration.details}` : '',
    `Submitted: ${registration.submittedAt}`,
    `ID: ${registration.id}`
  ].filter(Boolean).join('\n');

  const waLink = `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(details)}`;
  console.log('\n=== NEW HEAVEN EVENT INTEREST ===');
  console.log(details);
  console.log('Admin dashboard:', `${SITE_URL}/admin.html`);
  console.log('=================================\n');

  res.status(201).json({
    ok: true,
    registration,
    notify: { whatsappNumber: ADMIN_WHATSAPP_NUMBER, whatsappLink: waLink, adminEmail: ADMIN_EMAIL }
  });
});

// Admin: event registers
app.get('/api/admin/event-registers', auth, (_req, res) => {
  const registrations = db.prepare('SELECT * FROM event_registrations ORDER BY submittedAt DESC').all();
  res.json({ ok: true, registrations });
});

app.post('/api/admin/event-registers/:id/status', auth, (req, res) => {
  const status = clean(req.body.status);
  if (!['new', 'contacted', 'archived'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const updatedAt = new Date().toISOString();
  const result = db.prepare('UPDATE event_registrations SET status = ?, updatedAt = ? WHERE id = ?').run(status, updatedAt, req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Registration not found.' });
  const registration = db.prepare('SELECT * FROM event_registrations WHERE id = ?').get(req.params.id);
  res.json({ ok: true, registration });
});

app.delete('/api/admin/event-registers/:id', auth, (req, res) => {
  const result = db.prepare('DELETE FROM event_registrations WHERE id = ?').run(req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Registration not found.' });
  res.json({ ok: true, deleted: req.params.id });
});

// Admin list
app.get('/api/admin/applications', auth, (req, res) => {
  const apps = db.prepare('SELECT * FROM applications ORDER BY submittedAt DESC').all().map(row => ({ ...row, whatsappLink: `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(formatDetails(row))}` }));
  res.json({ ok: true, applications: apps, config: { adminEmail: ADMIN_EMAIL, whatsappNumber: ADMIN_WHATSAPP_NUMBER, gmailConfigured: !!(GMAIL_USER && GMAIL_APP_PASSWORD) } });
});

// Accept / reject with email
app.post('/api/admin/applications/:id/status', auth, async (req, res) => {
  const { id } = req.params;
  const status = clean(req.body.status);
  if (!['accepted', 'rejected', 'pending'].includes(status)) return res.status(400).json({ error: 'Invalid status' });

  const appEntry = db.prepare('SELECT * FROM applications WHERE id = ?').get(id);
  if (!appEntry) return res.status(404).json({ error: 'Not found' });

  appEntry.status = status;
  appEntry.updatedAt = new Date().toISOString();
  if (status === 'accepted') appEntry.acceptedAt = appEntry.acceptedAt || new Date().toISOString();
  if (status === 'rejected') appEntry.rejectedAt = appEntry.rejectedAt || new Date().toISOString();
  if (status === 'pending') { appEntry.acceptedAt = null; appEntry.rejectedAt = null; }

  let emailSent = false;
  let emailError = null;
  let emailType = '';

  if (status === 'accepted') {
    emailType = 'acceptance';
    try {
      const { subject, text, html } = sendAcceptanceEmail(appEntry);
      await getMailerAndSend(appEntry, subject, html, text);
      emailSent = true;
      appEntry.acceptanceEmailSentAt = new Date().toISOString();
      appEntry.acceptanceEmailError = null;
    } catch (err) {
      emailError = err.message || String(err);
      appEntry.acceptanceEmailError = emailError;
    }
  } else if (status === 'rejected') {
    emailType = 'rejection';
    try {
      const { subject, text, html } = sendRejectionEmail(appEntry);
      await getMailerAndSend(appEntry, subject, html, text);
      emailSent = true;
      appEntry.rejectionEmailSentAt = new Date().toISOString();
      appEntry.rejectionEmailError = null;
    } catch (err) {
      emailError = err.message || String(err);
      appEntry.rejectionEmailError = emailError;
    }
  }

  db.prepare(`UPDATE applications SET
    status=@status, updatedAt=@updatedAt, acceptedAt=@acceptedAt, rejectedAt=@rejectedAt,
    acceptanceEmailSentAt=@acceptanceEmailSentAt, acceptanceEmailError=@acceptanceEmailError,
    rejectionEmailSentAt=@rejectionEmailSentAt, rejectionEmailError=@rejectionEmailError
    WHERE id=@id`).run({
    id: appEntry.id,
    status: appEntry.status,
    updatedAt: appEntry.updatedAt,
    acceptedAt: appEntry.acceptedAt,
    rejectedAt: appEntry.rejectedAt,
    acceptanceEmailSentAt: appEntry.acceptanceEmailSentAt,
    acceptanceEmailError: appEntry.acceptanceEmailError,
    rejectionEmailSentAt: appEntry.rejectionEmailSentAt,
    rejectionEmailError: appEntry.rejectionEmailError
  });

  res.json({ ok: true, application: { ...appEntry, whatsappLink: `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(formatDetails(appEntry))}` }, emailSent, emailError, emailType });
});

// Admin: delete a volunteer application
app.delete('/api/admin/applications/:id', auth, (req, res) => {
  const result = db.prepare('DELETE FROM applications WHERE id = ?').run(req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true, deleted: req.params.id });
});

// Resend email
app.post('/api/admin/applications/:id/resend-email', auth, async (req, res) => {
  const appEntry = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id);
  if (!appEntry) return res.status(404).json({ error: 'Not found' });
  const requested = clean(req.body.type);
  const emailType = requested === 'acceptance' || requested === 'rejection'
    ? requested
    : (appEntry.status === 'rejected' ? 'rejection' : 'acceptance');
  const sentAtKey = emailType === 'rejection' ? 'rejectionEmailSentAt' : 'acceptanceEmailSentAt';
  const errorKey = emailType === 'rejection' ? 'rejectionEmailError' : 'acceptanceEmailError';
  try {
    const { subject, text, html } = emailType === 'rejection'
      ? sendRejectionEmail(appEntry)
      : sendAcceptanceEmail(appEntry);
    await getMailerAndSend(appEntry, subject, html, text);
    appEntry[sentAtKey] = new Date().toISOString();
    appEntry[errorKey] = null;
    appEntry.updatedAt = new Date().toISOString();
    db.prepare(`UPDATE applications SET ${sentAtKey}=@${sentAtKey}, ${errorKey}=@${errorKey}, updatedAt=@updatedAt WHERE id=@id`).run({ id: appEntry.id, [sentAtKey]: appEntry[sentAtKey], [errorKey]: appEntry[errorKey], updatedAt: appEntry.updatedAt });
    res.json({ ok: true, emailType, application: { ...appEntry, whatsappLink: `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(formatDetails(appEntry))}` } });
  } catch (err) {
    appEntry[errorKey] = err.message || String(err);
    appEntry.updatedAt = new Date().toISOString();
    db.prepare(`UPDATE applications SET ${errorKey}=@${errorKey}, updatedAt=@updatedAt WHERE id=@id`).run({ id: appEntry.id, [errorKey]: appEntry[errorKey], updatedAt: appEntry.updatedAt });
    res.status(500).json({ error: appEntry[errorKey] });
  }
});

// Admin config
app.get('/api/admin/config', auth, (req, res) => {
  res.json({ ok: true, adminEmail: ADMIN_EMAIL, whatsappNumber: ADMIN_WHATSAPP_NUMBER, gmailConfigured: !!(GMAIL_USER && GMAIL_APP_PASSWORD), siteUrl: SITE_URL });
});

// Save Event Mode settings
app.post('/api/admin/event-mode', auth, (req, res) => {
  const input = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  const current = JSON.parse(getSetting('eventMode', { enabled: false }).value || '{}');
  const rawEnabled = input.enabled;
  const enabled = rawEnabled === true || String(rawEnabled) === 'true' || String(rawEnabled) === 'yes'
    ? true
    : (rawEnabled === false || String(rawEnabled) === 'false' || String(rawEnabled) === 'no' ? false : !!current.enabled);
  const next = {
    enabled,
    title: input.title != null ? clean(input.title).slice(0, 140) : current.title,
    description: input.description != null ? clean(input.description).slice(0, 1200) : current.description,
    intro: input.intro != null ? clean(input.intro).slice(0, 800) : current.intro,
    initiativeId: input.initiativeId != null ? clean(input.initiativeId).slice(0, 80) : current.initiativeId,
    updatedAt: new Date().toISOString()
  };
  setSetting('eventMode', next);
  res.json({ ok: true, eventMode: next });
});

// Public configuration
app.get('/api/public-config', (_req, res) => {
  const events = db.prepare("SELECT * FROM events WHERE status = 'published' ORDER BY createdAt DESC").all().map(ev => ({
    id: ev.id,
    title: ev.title,
    description: ev.description,
    location: ev.location,
    date: ev.date,
    imageUrl: ev.imageUrl
  }));
  const mode = JSON.parse(getSetting('eventMode', { enabled: false }).value || '{}');
  const content = JSON.parse(getSetting('content', {}).value || '{}');
  res.json({
    ok: true,
    eventMode: { enabled: !!mode.enabled, title: mode.title || '', description: mode.description || '', intro: mode.intro || '', initiativeId: mode.initiativeId || '', updatedAt: mode.updatedAt || '' },
    events,
    content,
    contact: { whatsappNumber: ADMIN_WHATSAPP_NUMBER }
  });
});

// Events CRUD
app.get('/api/admin/events', auth, (req, res) => {
  const events = db.prepare('SELECT * FROM events ORDER BY createdAt DESC').all();
  res.json({ ok: true, events });
});

app.post('/api/admin/events', auth, (req, res) => {
  const input = req.body.event && typeof req.body.event === 'object' ? req.body.event : req.body;
  const title = clean(input.title).slice(0, 140);
  if (!title) return res.status(400).json({ error: 'Event title is required.' });
  const status = ['published', 'draft', 'archived'].includes(clean(input.status)) ? clean(input.status) : 'draft';
  const now = new Date().toISOString();
  const id = clean(input.id);
  const existing = id ? db.prepare('SELECT * FROM events WHERE id = ?').get(id) : null;
  const event = {
    id: existing ? existing.id : (id || crypto.randomUUID()),
    title,
    description: clean(input.description).slice(0, 1600),
    location: clean(input.location).slice(0, 160),
    date: clean(input.date).slice(0, 80),
    status,
    imageUrl: clean(input.imageUrl).slice(0, 500),
    createdAt: existing ? existing.createdAt : now,
    updatedAt: now
  };
  if (existing) {
    db.prepare('UPDATE events SET title=?, description=?, location=?, date=?, status=?, imageUrl=?, updatedAt=? WHERE id=?')
      .run(event.title, event.description, event.location, event.date, event.status, event.imageUrl, event.updatedAt, event.id);
  } else {
    db.prepare('INSERT INTO events (id,title,description,location,date,status,imageUrl,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(event.id, event.title, event.description, event.location, event.date, event.status, event.imageUrl, event.createdAt, event.updatedAt);
  }
  res.json({ ok: true, event });
});

app.delete('/api/admin/events/:id', auth, (req, res) => {
  const result = db.prepare('DELETE FROM events WHERE id = ?').run(req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Event not found.' });
  res.json({ ok: true, deleted: req.params.id });
});

// Content management
app.get('/api/admin/content', auth, (req, res) => {
  const content = JSON.parse(getSetting('content', {}).value || '{}');
  res.json({ ok: true, content });
});

app.post('/api/admin/content', auth, (req, res) => {
  const input = req.body.content && typeof req.body.content === 'object' ? req.body.content : req.body;
  const next = JSON.parse(getSetting('content', {}).value || '{}');
  const CONTENT_KEYS = [
    'heroTitle', 'heroLead', 'philosophyTitle', 'philosophyLead',
    'opportunitiesTitle', 'opportunitiesLead', 'impactTitle', 'impactLead',
    'joinTitle', 'joinLead', 'contactEmail'
  ];
  CONTENT_KEYS.forEach(key => {
    if (Object.prototype.hasOwnProperty.call(input, key)) next[key] = clean(input[key]).slice(0, /Lead$/.test(key) ? 600 : 160);
  });
  setSetting('content', next);
  res.json({ ok: true, content: next });
});

// Notes
app.post('/api/admin/applications/:id/notes', auth, (req, res) => {
  const notes = clean(req.body.notes).slice(0, 2000);
  const updatedAt = new Date().toISOString();
  const result = db.prepare('UPDATE applications SET adminNotes = ?, updatedAt = ? WHERE id = ?').run(notes, updatedAt, req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Not found' });
  const appEntry = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id);
  res.json({ ok: true, application: { ...appEntry, whatsappLink: `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(formatDetails(appEntry))}` } });
});

// Password change
app.post('/api/admin/password', auth, (req, res) => {
  const next = clean(req.body.newPassword);
  if (next.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(next, salt, 32).toString('hex');
  setSetting('adminPasswordHash', `${salt}:${hash}`);
  res.json({ ok: true });
});

// Ratings
app.post('/api/ratings', (req, res) => {
  const rating = Number(req.body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Rating must be a whole number from 1 to 5.' });
  }
  const note = clean(req.body.note).slice(0, 280);
  const page = /^https?:\/\//i.test(clean(req.body.page)) ? clean(req.body.page).slice(0, 300) : '';
  const clientId = clean(req.body.clientId).slice(0, 80) || crypto.randomUUID();
  const now = new Date().toISOString();
  const existing = clientId ? db.prepare('SELECT id FROM ratings WHERE clientId = ?').get(clientId) : null;
  if (existing) {
    db.prepare('UPDATE ratings SET rating = ?, note = ?, page = ?, updatedAt = ? WHERE id = ?').run(rating, note, page, now, existing.id);
    return res.json({ ok: true, updated: true });
  }
  db.prepare('INSERT INTO ratings (id, clientId, rating, note, page, createdAt, updatedAt) VALUES (?,?,?,?,?,?)')
    .run(crypto.randomUUID(), clientId, rating, note, page, now, now);
  res.json({ ok: true });
});

app.get('/api/admin/ratings', auth, (_req, res) => {
  const ratings = db.prepare('SELECT * FROM ratings ORDER BY createdAt DESC LIMIT 200').all();
  const count = ratings.length;
  const total = ratings.reduce((sum, r) => sum + Number(r.rating || 0), 0);
  const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  ratings.forEach(r => { if (breakdown[r.rating] != null) breakdown[r.rating] += 1; });
  res.json({ ok: true, ratings, summary: { count, average: count ? Math.round((total / count) * 10) / 10 : 0, breakdown } });
});

// Manage account
app.post('/api/admin/account/lock', auth, (req, res) => {
  res.json({ ok: true });
});

// Server start
app.listen(PORT, () => {
  console.log(`HEAVEN server running at ${SITE_URL}`);
  console.log(`Admin dashboard: ${SITE_URL}/admin.html`);
  console.log(`WhatsApp notify number: ${ADMIN_WHATSAPP_NUMBER}`);
  console.log(`Admin email: ${ADMIN_EMAIL}`);
  console.log(`Gmail configured: ${!!(GMAIL_USER && GMAIL_APP_PASSWORD)}`);
  if (!process.env.ADMIN_PASSWORD) {
    console.warn('[security] ADMIN_PASSWORD is not set — admin API endpoints are disabled (503) until a password is configured. Set ADMIN_PASSWORD in your environment (or .env) before using the admin dashboard.');
  }
});