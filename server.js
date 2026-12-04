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
// Rate limiting keys on req.ip, so only trust X-Forwarded-For from a proxy we
// actually run behind. Direct clients must not be able to spoof their identity.
app.set('trust proxy', false);
app.use(express.json());
const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || '').trim();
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
  CREATE TABLE IF NOT EXISTS sparks (
    id TEXT PRIMARY KEY,
    message TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    clientId TEXT NOT NULL DEFAULT '',
    clientIp TEXT NOT NULL DEFAULT '',
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_sparks_status_createdAt ON sparks(status, createdAt DESC);
`);

// Migration for existing databases: bind each rating to the IP that created it
// so updates cannot come from a different, unverified caller.
try {
  db.exec(`ALTER TABLE ratings ADD COLUMN clientIp TEXT NOT NULL DEFAULT ''`);
} catch (_) {
  // Column already exists.
}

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

function validatePayload(body) {
  body = body && typeof body === 'object' ? body : {};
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
  const skills = Array.isArray(body.skills)
    ? body.skills.map(value => clean(String(value))).filter(Boolean)
    : clean(body.skills).split(',').map(value => value.trim()).filter(Boolean);
  const eventMode = JSON.parse(getSetting('eventMode', { enabled: false }).value || '{}');
  const eventModeEnabled = eventMode.enabled === true;
  const eventParticipationChoice = clean(body.eventParticipationChoice).toLowerCase();
  const eventInterest = clean(body.eventInterest);
  const eventAvailability = clean(body.eventAvailability);
  const eventResponseDetails = clean(body.eventResponseDetails);
  const applicationType = clean(body.application_type);

  // Age validation
  let age = 0;
  if (!ageRaw) errors.age = 'Age is required.';
  else if (!Number.isInteger(age = Number(ageRaw)) || age < 10 || age > 100) errors.age = 'Age must be 10-100.';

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
  if (!skills.length) errors.skills = 'Choose at least one role.';
  if (eventModeEnabled && !['yes', 'no'].includes(eventParticipationChoice)) errors.eventParticipationChoice = 'Event participation choice required.';
  if (eventModeEnabled && eventParticipationChoice === 'yes' && !eventResponseDetails) errors.eventResponseDetails = 'Please tell us why you would like to participate.';
  if (eventModeEnabled && eventParticipationChoice === 'yes' && !eventAvailability) errors.eventAvailability = 'Event availability is required.';
  if (applicationType && !['community', 'volunteer', '1', '2'].includes(applicationType)) errors.application_type = 'Invalid application type.';

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    data: {
      name, number, age, email, experience, experienceDetails,
      more, city, availability, hearAbout,
      skills: skills.join(', '),
      contactPreference,
      consent,
      eventParticipationEnabled: eventModeEnabled && ['yes', 'no'].includes(eventParticipationChoice) ? 'yes' : 'no',
      eventParticipationChoice: eventModeEnabled ? eventParticipationChoice : '',
      eventId: eventModeEnabled ? clean(eventMode.initiativeId || body.eventId).slice(0, 80) : '',
      eventInterest: eventModeEnabled && eventParticipationChoice === 'yes' ? eventInterest.slice(0, 160) : '',
      eventAvailability: eventModeEnabled && eventParticipationChoice === 'yes' ? eventAvailability.slice(0, 80) : '',
      eventResponseDetails: eventModeEnabled && eventParticipationChoice === 'yes' ? eventResponseDetails.slice(0, 1000) : '',
      applicationType: applicationType || 'community'
    }
  };
}

function verifyAdminPassword(pass) {
  const overrideRow = getSetting('adminPasswordHash', '');
  const override = overrideRow.value;
  if (override && override.includes(':')) {
    const [salt, expected] = override.split(':');
    const actual = crypto.scryptSync(String(pass || ''), salt, 32).toString('hex');
    return actual.length === expected.length && crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
  }
  if (!ADMIN_PASSWORD) return false; // Fail closed: no password configured means no admin access.
  const a = crypto.createHash('sha256').update(String(pass || '')).digest();
  const b = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

function auth(req, res, next) {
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

function formatDetails(application) {
  return [
    'HEAVEN Volunteer Application',
    `Name: ${application.name}`,
    `Number: ${application.number}`,
    `Age: ${application.age}`,
    `Email: ${application.email}`,
    `City / area: ${application.city || '-'}`,
    `Availability: ${application.availability || '-'}`,
    `Preferred contact: ${application.contactPreference || '-'}`,
    `Skills: ${application.skills || '-'}`,
    `Heard about us: ${application.hearAbout || '-'}`,
    `Experience: ${application.experience === 'yes' ? 'Yes' : 'No'}`,
    `Experience details: ${application.experience === 'yes' ? (application.experienceDetails || '-') : '-'}`,
    `About them: ${application.more || '-'}`,
    `Submitted: ${application.submittedAt}`,
    `Status: ${application.status}`,
    `ID: ${application.id}`
  ].join('\n');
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

// Rate limiting: buckets keyed by req.ip (never a client-controlled header),
// with expired entries pruned on every request so the map cannot grow forever.
function createRateLimiter({ windowMs, max }) {
  const hits = new Map();
  return function rateLimit(req, res, next) {
    const ip = (req.ip || req.socket.remoteAddress || 'unknown').toString();
    const now = Date.now();
    for (const [key, times] of hits) {
      const alive = times.filter(t => now - t < windowMs);
      if (alive.length) hits.set(key, alive);
      else hits.delete(key);
    }
    const fresh = (hits.get(ip) || []).filter(t => now - t < windowMs);
    if (fresh.length >= max) return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    fresh.push(now);
    hits.set(ip, fresh);
    next();
  };
}

const submitRateLimit = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 8 });
const ratingRateLimit = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 30 });
const sparkPostRateLimit = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 5 });
const sparkGetRateLimit = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 60 });
const adminRateLimit = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 60 });
app.use('/api/admin', adminRateLimit);

// Submit application
app.post('/api/applications', submitRateLimit, (req, res) => {
  const v = validatePayload(req.body);
  if (!v.ok) return res.status(400).json({ error: 'Validation failed', errors: v.errors });

  const now = new Date().toISOString();
  const appId = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
  const { applicationType, ...submissionData } = v.data;

  const application = {
    id: appId,
    ...submissionData,
    application_type: applicationType,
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
  .run(application);

  // Generate WhatsApp notify link
  const waText = encodeURIComponent(formatDetails(application) + '\n\nPlease confirm or reject this volunteer in the HEAVEN admin dashboard.');
  const waLink = `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${waText}`;

  console.log('\n=== NEW HEAVEN APPLICATION ===');
  console.log(`Application ${application.id} received (status: ${application.status}, type: ${application.application_type}).`);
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
    const email = emailType === 'rejection' ? sendRejectionEmail(appEntry) : sendAcceptanceEmail(appEntry);
    await getMailerAndSend(appEntry, email.subject, email.html, email.text);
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
    eventMode: { enabled: !!mode.enabled, title: mode.title || '', description: mode.description || '', intro: mode.intro || '', initiativeId: mode.initiativeId || '' },
    events,
    content,
    contact: { whatsappNumber: ADMIN_WHATSAPP_NUMBER }
  });
});

app.post('/api/admin/event-mode', auth, (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const input = body.eventMode && typeof body.eventMode === 'object' ? body.eventMode : body;
  const title = clean(input.title).slice(0, 140);
  if (!title) return res.status(400).json({ error: 'Event Mode title is required.' });
  const eventMode = {
    enabled: input.enabled === true,
    title,
    description: clean(input.description).slice(0, 600),
    intro: clean(input.intro).slice(0, 600),
    initiativeId: clean(input.initiativeId).slice(0, 80),
    updatedAt: new Date().toISOString()
  };
  setSetting('eventMode', eventMode);
  res.json({ ok: true, eventMode });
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
app.post('/api/ratings', ratingRateLimit, (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Rating must be a whole number from 1 to 5.' });
  }
  const note = clean(body.note).slice(0, 280);
  const page = /^https?:\/\//i.test(clean(body.page)) ? clean(body.page).slice(0, 300) : '';
  const clientId = clean(body.clientId).slice(0, 80) || crypto.randomUUID();
  const clientIp = (req.ip || req.socket.remoteAddress || '').toString();
  const now = new Date().toISOString();
  const existing = clientId ? db.prepare('SELECT id, clientIp FROM ratings WHERE clientId = ?').get(clientId) : null;
  if (existing) {
    // Only the IP that created a rating may update it. A caller supplying
    // another visitor's clientId gets an ok response but changes nothing.
    if (existing.clientIp && existing.clientIp !== clientIp) {
      return res.json({ ok: true, updated: false });
    }
    db.prepare('UPDATE ratings SET rating = ?, note = ?, page = ?, clientIp = ?, updatedAt = ? WHERE id = ?').run(rating, note, page, clientIp, now, existing.id);
    return res.json({ ok: true, updated: true });
  }
  db.prepare('INSERT INTO ratings (id, clientId, rating, note, page, clientIp, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?)')
    .run(crypto.randomUUID(), clientId, rating, note, page, clientIp, now, now);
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

// ===================== SPARKS (PASS-IT-ON) =====================
const MAX_SPARKS = 500;
const MAX_PENDING_SPARKS = 200;
const SPARK_URL_RE = /(https?:\/\/|www\.|[a-z0-9-]+\.(com|org|net|io|edu|gov|co|me|ly|eg)\b)/i;
const SPARK_EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const SPARK_PHONE_RE = /(?:\+?\d[\d\s\-().]{6,}\d)/;
const SPARK_HANDLE_RE = /(?:^|\s)@[a-z0-9_.]{2,}/i;
const SPARK_PROFANITY_RE = /\b(fuck|shit|bitch|asshole|bastard|slut|whore|cunt|dick|nigger|faggot|retard)\b/i;

function hasDisallowedSparkContent(text) {
  if (!text) return '';
  if (/[<>]/.test(text)) return 'HTML tags are not allowed.';
  if (SPARK_URL_RE.test(text) || SPARK_EMAIL_RE.test(text) || SPARK_PHONE_RE.test(text) || SPARK_HANDLE_RE.test(text)) {
    return 'Links, handles, and contact details are not allowed in sparks.';
  }
  if (SPARK_PROFANITY_RE.test(text)) {
    return 'Please keep your spark kind and free of offensive language.';
  }
  return '';
}

function validateSparkPayload(body) {
  body = body && typeof body === 'object' ? body : {};
  const errors = {};
  const message = clean(body.message).replace(/\s+/g, ' ').trim();
  const author = clean(body.author).replace(/\s+/g, ' ').trim();
  const clientId = clean(body.clientId).slice(0, 80);

  if (!message || message.length < 3) errors.message = 'Spark message must be at least 3 characters.';
  else if (message.length > 140) errors.message = 'Spark message must be 140 characters or fewer.';
  else {
    const msgIssue = hasDisallowedSparkContent(message);
    if (msgIssue) errors.message = msgIssue;
  }

  if (author.length > 40) errors.author = 'Display name must be 40 characters or fewer.';
  else if (author) {
    const authorIssue = hasDisallowedSparkContent(author);
    if (authorIssue) errors.author = authorIssue;
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    data: { message, author, clientId }
  };
}

function pruneSparksBeforeInsert() {
  const pendingCount = db.prepare("SELECT COUNT(*) AS cnt FROM sparks WHERE status = 'pending'").get().cnt;
  if (pendingCount >= MAX_PENDING_SPARKS) {
    const excess = pendingCount - MAX_PENDING_SPARKS + 1;
    db.prepare(`
      DELETE FROM sparks WHERE id IN (
        SELECT id FROM sparks WHERE status = 'pending' ORDER BY createdAt ASC LIMIT ?
      )
    `).run(excess);
  }
}

function pruneSparksAfterInsert() {
  const totalCount = db.prepare('SELECT COUNT(*) AS cnt FROM sparks').get().cnt;
  if (totalCount > MAX_SPARKS) {
    const excess = totalCount - MAX_SPARKS;
    db.prepare(`
      DELETE FROM sparks WHERE id IN (
        SELECT id FROM sparks
        ORDER BY CASE status WHEN 'rejected' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END ASC, createdAt ASC
        LIMIT ?
      )
    `).run(excess);
  }
}

app.get('/api/sparks', sparkGetRateLimit, (req, res) => {
  const rawLimit = parseInt(String(req.query.limit || '5'), 10);
  const limit = Math.min(10, Math.max(1, Number.isFinite(rawLimit) ? rawLimit : 5));
  const sparks = db.prepare(`
    SELECT id, message, author, createdAt
    FROM (
      SELECT id, message, author, createdAt
      FROM sparks
      WHERE status = 'approved'
      ORDER BY createdAt DESC
      LIMIT 100
    )
    ORDER BY RANDOM()
    LIMIT ?
  `).all(limit);
  res.json({ ok: true, sparks });
});

app.post('/api/sparks', sparkPostRateLimit, (req, res) => {
  const v = validateSparkPayload(req.body);
  if (!v.ok) {
    return res.status(400).json({ ok: false, error: v.errors.message || v.errors.author || 'Validation failed', errors: v.errors });
  }
  const now = new Date().toISOString();
  const id = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
  const clientIp = (req.ip || req.socket.remoteAddress || '').toString();

  pruneSparksBeforeInsert();
  db.prepare(`
    INSERT INTO sparks (id, message, author, status, clientId, clientIp, createdAt, updatedAt)
    VALUES (?, ?, ?, 'pending', ?, ?, ?, ?)
  `).run(id, v.data.message, v.data.author, v.data.clientId, clientIp, now, now);
  pruneSparksAfterInsert();

  res.status(201).json({
    ok: true,
    spark: { id, message: v.data.message, author: v.data.author, status: 'pending', createdAt: now }
  });
});

app.get('/api/admin/sparks', auth, (req, res) => {
  const status = clean(req.query.status).toLowerCase();
  const sparks = ['pending', 'approved', 'rejected'].includes(status)
    ? db.prepare('SELECT id, message, author, status, createdAt, updatedAt FROM sparks WHERE status = ? ORDER BY createdAt DESC LIMIT 500').all(status)
    : db.prepare('SELECT id, message, author, status, createdAt, updatedAt FROM sparks ORDER BY createdAt DESC LIMIT 500').all();
  res.json({ ok: true, sparks });
});

app.post('/api/admin/sparks/:id/status', auth, (req, res) => {
  const status = clean(req.body && req.body.status).toLowerCase();
  if (!['approved', 'rejected', 'pending'].includes(status)) {
    return res.status(400).json({ ok: false, error: 'Invalid status' });
  }
  const updatedAt = new Date().toISOString();
  const result = db.prepare('UPDATE sparks SET status = ?, updatedAt = ? WHERE id = ?').run(status, updatedAt, req.params.id);
  if (!result.changes) return res.status(404).json({ ok: false, error: 'Not found' });
  const spark = db.prepare('SELECT id, message, author, status, createdAt, updatedAt FROM sparks WHERE id = ?').get(req.params.id);
  res.json({ ok: true, spark });
});

// Manage account
app.post('/api/admin/account/lock', auth, (req, res) => {
  res.json({ ok: true });
});

// Server start
app.listen(PORT, () => {
  console.log(`HEAVEN server running at ${SITE_URL}`);
  console.log(`Admin dashboard: ${SITE_URL}/admin.html`);
  console.log(`Admin contact configured: ${!!(ADMIN_WHATSAPP_NUMBER && ADMIN_EMAIL)}`);
  console.log(`Gmail configured: ${!!(GMAIL_USER && GMAIL_APP_PASSWORD)}`);
});