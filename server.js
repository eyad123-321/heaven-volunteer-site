require('dotenv').config();
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { DatabaseSync } = require('node:sqlite');

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'heaven-admin';
const ADMIN_WHATSAPP_NUMBER = (process.env.ADMIN_WHATSAPP_NUMBER || '201223572301').replace(/\D/g, '');
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'eyad.mostafa.marzok@gmail.com';
const GMAIL_USER = process.env.GMAIL_USER || '';
const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD || '';
const SITE_URL = process.env.SITE_URL || `http://localhost:${PORT}`;

const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'heaven.db');
const LEGACY_JSON = path.join(DATA_DIR, 'applications.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(DB_FILE);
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
    status TEXT NOT NULL DEFAULT 'pending',
    submittedAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    acceptedAt TEXT,
    rejectedAt TEXT,
    acceptanceEmailSentAt TEXT,
    acceptanceEmailError TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_applications_submittedAt ON applications(submittedAt DESC);
`);

// Add newer volunteer-profile columns without changing or deleting existing rows.
const EXTRA_COLUMNS = {
  city: 'TEXT NOT NULL DEFAULT \'\'',
  availability: 'TEXT NOT NULL DEFAULT \'\'',
  hearAbout: 'TEXT NOT NULL DEFAULT \'\'',
  skills: 'TEXT NOT NULL DEFAULT \'\'',
  contactPreference: 'TEXT NOT NULL DEFAULT \'\'',
  consent: 'TEXT NOT NULL DEFAULT \'\'',
  rejectionEmailSentAt: 'TEXT',
  rejectionEmailError: 'TEXT',
  eventParticipationEnabled: 'TEXT NOT NULL DEFAULT \'\'',
  eventParticipationChoice: 'TEXT NOT NULL DEFAULT \'\'',
  eventId: 'TEXT NOT NULL DEFAULT \'\'',
  eventInterest: 'TEXT NOT NULL DEFAULT \'\'',
  eventAvailability: 'TEXT NOT NULL DEFAULT \'\'',
  eventResponseDetails: 'TEXT NOT NULL DEFAULT \'\'',
  adminNotes: 'TEXT NOT NULL DEFAULT \'\''
};
const existingColumns = new Set(db.prepare('PRAGMA table_info(applications)').all().map(r => r.name));
Object.entries(EXTRA_COLUMNS).forEach(([column, definition]) => {
  if (!existingColumns.has(column)) db.exec(`ALTER TABLE applications ADD COLUMN ${column} ${definition}`);
});

// Settings, events and ratings keep their own tables. No application row is ever rewritten by them.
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
`);

const DEFAULT_EVENT_MODE = {
  enabled: false,
  title: 'Hospital Companion Initiative',
  description: 'Spend time with patients, offer companionship and help create positive moments during approved hospital visits.',
  intro: 'Beyond growing together, we believe in helping others have a better life. Join us in creating meaningful moments for people who need support.',
  initiativeId: ''
};

const CONTENT_KEYS = [
  'heroTitle', 'heroLead', 'philosophyTitle', 'philosophyLead',
  'opportunitiesTitle', 'opportunitiesLead', 'impactTitle', 'impactLead',
  'joinTitle', 'joinLead', 'contactEmail'
];

function getSetting(key, fallback) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  if (!row) return fallback;
  try {
    const parsed = JSON.parse(row.value);
    return parsed == null ? fallback : parsed;
  } catch (_) {
    return row.value;
  }
}

function setSetting(key, value) {
  const serialized = typeof value === 'object' ? JSON.stringify(value) : String(value == null ? '' : value);
  db.prepare(`INSERT INTO settings (key, value, updatedAt) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt`)
    .run(key, serialized, new Date().toISOString());
}

function getEventMode() {
  return { ...DEFAULT_EVENT_MODE, ...(getSetting('eventMode', {}) || {}) };
}

function getContent() {
  const stored = getSetting('content', {}) || {};
  const content = {};
  CONTENT_KEYS.forEach(key => { content[key] = stored[key] ? String(stored[key]) : ''; });
  return content;
}

// Seed defaults once; existing values are always respected.
if (!db.prepare('SELECT 1 FROM settings WHERE key = ?').get('eventMode')) {
  setSetting('eventMode', { ...DEFAULT_EVENT_MODE, updatedAt: new Date().toISOString() });
}
if (!db.prepare('SELECT 1 FROM settings WHERE key = ?').get('content')) {
  setSetting('content', getContent());
}

function rowToApp(row) {
  if (!row) return null;
  return { ...row, age: Number(row.age) };
}

function migrateLegacyJson() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM applications').get().c;
  if (count > 0) return;
  const candidates = [LEGACY_JSON, path.join(__dirname, 'data', 'applications.json')];
  const src = candidates.find(p => fs.existsSync(p));
  if (!src) return;
  console.log('Migrating legacy applications from', src);
  try {
    const raw = fs.readFileSync(src, 'utf8').replace(/^\uFEFF/, '');
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr) || arr.length === 0) return;
    const insert = db.prepare(`INSERT OR IGNORE INTO applications
      (id,name,number,age,email,experience,experienceDetails,more,status,submittedAt,updatedAt,acceptedAt,rejectedAt,acceptanceEmailSentAt,acceptanceEmailError,rejectionEmailSentAt,rejectionEmailError)
      VALUES (@id,@name,@number,@age,@email,@experience,@experienceDetails,@more,@status,@submittedAt,@updatedAt,@acceptedAt,@rejectedAt,@acceptanceEmailSentAt,@acceptanceEmailError,@rejectionEmailSentAt,@rejectionEmailError)`);
    db.exec('BEGIN');
    try {
      for (const a of arr) {
        insert.run({
          id: String(a.id || crypto.randomUUID()),
          name: String(a.name || ''),
          number: String(a.number || ''),
          age: Number(a.age || 0),
          email: String(a.email || ''),
          experience: String(a.experience || 'no'),
          experienceDetails: String(a.experienceDetails || ''),
          more: String(a.more || ''),
          status: String(a.status || 'pending'),
          submittedAt: String(a.submittedAt || new Date().toISOString()),
          updatedAt: String(a.updatedAt || a.submittedAt || new Date().toISOString()),
          acceptedAt: a.acceptedAt || null,
          rejectedAt: a.rejectedAt || null,
          acceptanceEmailSentAt: a.acceptanceEmailSentAt || null,
          acceptanceEmailError: a.acceptanceEmailError || null,
          rejectionEmailSentAt: a.rejectionEmailSentAt || null,
          rejectionEmailError: a.rejectionEmailError || null,
        });
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    console.log(`Migrated ${arr.length} applications from legacy JSON.`);
  } catch (err) {
    console.error('Legacy JSON migration failed:', err.message);
  }
}
migrateLegacyJson();

app.use(express.json({ limit: '200kb' }));
app.use(express.urlencoded({ extended: false }));

// Simple in-memory rate limit for submissions
const submitHits = new Map();
function rateLimitSubmit(req, res, next) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').toString().split(',')[0].trim();
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const max = 8;
  const entry = submitHits.get(ip) || [];
  const fresh = entry.filter(t => now - t < windowMs);
  if (fresh.length >= max) return res.status(429).json({ error: 'Too many submissions. Please try again later.' });
  fresh.push(now);
  submitHits.set(ip, fresh);
  next();
}

function clean(v) { return typeof v === 'string' ? v.trim() : ''; }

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
  const consent = clean(body.consent);
  const skillsRaw = Array.isArray(body.skills) ? body.skills.map(clean).filter(Boolean) : clean(body.skills).split(',').map(s => s.trim()).filter(Boolean);
  const skills = [...new Set(skillsRaw)].join(', ');
  const contactPreference = clean(body.contactPreference);

  if (!name) errors.name = 'Name is required.';
  if (!number) errors.number = 'Number is required.';
  else if (!/^[0-9+\-\s()]{7,20}$/.test(number)) errors.number = 'Invalid number.';
  const age = Number(ageRaw);
  if (!ageRaw) errors.age = 'Age is required.';
  else if (!Number.isInteger(age) || age < 10 || age > 100) errors.age = 'Age must be 10-100.';
  if (!email) errors.email = 'Email is required.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Invalid email.';
  if (!city) errors.city = 'City or area is required.';
  if (!availability) errors.availability = 'Availability is required.';
  if (!contactPreference) errors.contactPreference = 'Contact preference is required.';
  if (consent !== 'yes') errors.consent = 'Consent is required.';
  if (!['yes', 'no'].includes(experience)) errors.experience = 'Experience is required.';
  if (experience === 'yes' && !experienceDetails) errors.experienceDetails = 'Experience details required.';

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    data: { name, number, age, email, experience, experienceDetails, more, city, availability, hearAbout, skills, contactPreference, consent }
  };
}

function verifyAdminPassword(pass) {
  const override = getSetting('adminPasswordHash', '');
  if (override && typeof override === 'string' && override.includes(':')) {
    const [salt, expected] = override.split(':');
    const actual = crypto.scryptSync(String(pass || ''), salt, 32).toString('hex');
    return actual.length === expected.length && crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
  }
  if (!ADMIN_PASSWORD) return true;
  return String(pass || '') === ADMIN_PASSWORD;
}

function auth(req, res, next) {
  const pass = req.header('x-admin-password') || '';
  if (!verifyAdminPassword(pass)) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

function publicEvent(event) {
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    location: event.location,
    date: event.date,
    imageUrl: event.imageUrl
  };
}

function eventFields(body) {
  const mode = getEventMode();
  const choice = clean(body.eventParticipationChoice).toLowerCase();
  const enabled = mode.enabled && (choice === 'yes' || choice === 'no');
  if (!enabled) {
    return { eventParticipationEnabled: 'no', eventParticipationChoice: '', eventId: '', eventInterest: '', eventAvailability: '', eventResponseDetails: '' };
  }
  return {
    eventParticipationEnabled: 'yes',
    eventParticipationChoice: choice,
    eventId: clean(mode.initiativeId || body.eventId).slice(0, 80),
    eventInterest: choice === 'yes' ? clean(body.eventInterest).slice(0, 160) : '',
    eventAvailability: choice === 'yes' ? clean(body.eventAvailability).slice(0, 80) : '',
    eventResponseDetails: choice === 'yes' ? clean(body.eventResponseDetails).slice(0, 1000) : ''
  };
}

function extraFromMore_(app) {
  const result = { message: '', city: '', availability: '', hearAbout: '', skills: '', contactPreference: '', consent: '' };
  const map = {
    'about me': 'message', 'message': 'message', 'more about them': 'message',
    'city / area': 'city', 'city': 'city', 'availability': 'availability',
    'heard about us': 'hearAbout', 'skills': 'skills',
    'preferred contact': 'contactPreference', 'contact preference': 'contactPreference',
    'consent': 'consent'
  };
  const loose = [];
  String(app.more || '').split(/\r?\n/).forEach(line => {
    const trimmed = String(line).trim();
    if (!trimmed) return;
    const idx = trimmed.indexOf(':');
    if (idx > 0) {
      const key = trimmed.slice(0, idx).trim().toLowerCase();
      const value = trimmed.slice(idx + 1).trim();
      const target = map[key];
      if (target) { if (!result[target]) result[target] = value; return; }
    }
    loose.push(trimmed);
  });
  if (!result.message) result.message = loose.join('\n') || String(app.more || '');
  return result;
}

function formatDetails(app) {
  const x = {
    message: app.message || extraFromMore_(app).message,
    city: app.city || extraFromMore_(app).city,
    availability: app.availability || extraFromMore_(app).availability,
    hearAbout: app.hearAbout || extraFromMore_(app).hearAbout,
    skills: app.skills || extraFromMore_(app).skills,
    contactPreference: app.contactPreference || extraFromMore_(app).contactPreference
  };
  return [
    `HEAVEN Volunteer Application`,
    `Name: ${app.name}`,
    `Number: ${app.number}`,
    `Age: ${app.age}`,
    `Email: ${app.email}`,
    `City / area: ${x.city || '-'}`,
    `Availability: ${x.availability || '-'}`,
    `Preferred contact: ${x.contactPreference || '-'}`,
    `Skills: ${x.skills || '-'}`,
    `Heard about us: ${x.hearAbout || '-'}`,
    `Experience: ${app.experience === 'yes' ? 'Yes' : 'No'}`,
    `Experience details: ${app.experience === 'yes' ? (app.experienceDetails || '-') : '-'}`,
    `About them: ${x.message || '-'}`,
    `Submitted: ${app.submittedAt}`,
    `Status: ${app.status}`,
    `ID: ${app.id}`
  ].join('\n');
}

function waLinkForApp(app) {
  const text = encodeURIComponent(formatDetails(app) + '\n\nPlease confirm or reject this volunteer in the HEAVEN admin dashboard.');
  return `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${text}`;
}

function getMailer() {
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD) return null;
  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD }
  });
}

function escapeHtml(str='') {
  return String(str ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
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

function stepHtml(num, title, text) {
  return `<div style="margin:0 0 14px;padding:14px 16px;background:#f7f9fc;border-left:3px solid #2479c9;border-radius:8px;">
    <div style="font-weight:700;color:#071a32;font-size:14px;">${num}. ${escapeHtml(title)}</div>
    <div style="color:#35506a;font-size:13px;margin-top:4px;">${escapeHtml(text)}</div>
  </div>`;
}

async function sendTemplatedEmail(app, subject, text, content, preheader) {
  const mailer = getMailer();
  if (!mailer) throw new Error('Gmail is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in .env.');
  await mailer.sendMail({
    from: `"HEAVEN" <${GMAIL_USER}>`,
    to: app.email,
    subject,
    text,
    html: emailShell(preheader, content)
  });
}

async function sendAcceptanceEmail(app) {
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

  const content = `<p style="margin:0 0 18px;font-size:16px;color:#071a32;font-weight:700;">Welcome to the family, ${escapeHtml(name)} 💙</p>
    <p style="margin:0 0 16px;">Thank you for applying to volunteer with HEAVEN. We read your application with care, and we are <strong>delighted to tell you that you have been accepted</strong> into our volunteer family.</p>
    <div style="background:#fff8ea;border:1px solid #f2c46b;border-radius:10px;padding:14px 16px;margin:0 0 22px;color:#7a5a15;font-size:13px;">✨ Your kindness is exactly what the people we visit need most.</div>
    <h3 style="color:#071a32;font-size:15px;margin:0 0 12px;">What happens next</h3>
    ${stepHtml(1, 'We will contact you', `On ${clean(app.number || 'your number')} via ${clean(app.contactPreference || 'your preferred method')}, to introduce ourselves and answer anything on your mind.`)}
    ${stepHtml(2, 'We will find your fit', 'Together we will choose a role and visit times that respect your availability and the kind of help you enjoy.')}
    ${stepHtml(3, 'Your first visit', 'We will send you everything you need — location, who to meet and what to expect — so you can arrive with confidence.')}
    <p style="margin:22px 0 0;color:#35506a;font-size:13px;">A small reminder: you do not need to be perfect. Bring your kindness, your patience and an open heart — that is more than enough.</p>
    <p style="margin:16px 0 0;color:#35506a;font-size:13px;">Questions before we speak? Message us on WhatsApp: <a href="https://wa.me/201223572301" style="color:#2479c9;text-decoration:none;">01223572301</a>.</p>`;

  await sendTemplatedEmail(app, subject, text, content, 'You are in — welcome to the HEAVEN family.');
}

async function sendRejectionEmail(app) {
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

  const content = `<p style="margin:0 0 18px;font-size:16px;color:#071a32;font-weight:700;">Dear ${escapeHtml(name)},</p>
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

  await sendTemplatedEmail(app, subject, text, content, 'Thank you for applying — an update from HEAVEN.');
}

// API
app.post('/api/applications', rateLimitSubmit, (req, res) => {
  const v = validatePayload(req.body);
  if (!v.ok) return res.status(400).json({ error: 'Validation failed', errors: v.errors });

  const now = new Date().toISOString();
  const appEntry = {
    id: crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex'),
    ...v.data,
    ...eventFields(req.body),
    adminNotes: '',
    status: 'pending', // pending | accepted | rejected
    submittedAt: now,
    updatedAt: now,
    acceptedAt: null,
    rejectedAt: null,
    acceptanceEmailSentAt: null,
    acceptanceEmailError: null,
    rejectionEmailSentAt: null,
    rejectionEmailError: null
  };

  db.prepare(`INSERT INTO applications
    (id,name,number,age,email,experience,experienceDetails,more,city,availability,hearAbout,skills,contactPreference,consent,status,submittedAt,updatedAt,acceptedAt,rejectedAt,acceptanceEmailSentAt,acceptanceEmailError,rejectionEmailSentAt,rejectionEmailError,eventParticipationEnabled,eventParticipationChoice,eventId,eventInterest,eventAvailability,eventResponseDetails,adminNotes)
    VALUES (@id,@name,@number,@age,@email,@experience,@experienceDetails,@more,@city,@availability,@hearAbout,@skills,@contactPreference,@consent,@status,@submittedAt,@updatedAt,@acceptedAt,@rejectedAt,@acceptanceEmailSentAt,@acceptanceEmailError,@rejectionEmailSentAt,@rejectionEmailError,@eventParticipationEnabled,@eventParticipationChoice,@eventId,@eventInterest,@eventAvailability,@eventResponseDetails,@adminNotes)`
  ).run(appEntry);

  const waLink = waLinkForApp(appEntry);
  console.log('\n=== NEW HEAVEN APPLICATION ===');
  console.log(formatDetails(appEntry));
  console.log('WhatsApp notify link:', waLink);
  console.log('Admin dashboard:', `${SITE_URL}/admin.html`);
  console.log('==============================\n');

  res.status(201).json({
    ok: true,
    application: appEntry,
    notify: {
      whatsappNumber: ADMIN_WHATSAPP_NUMBER,
      whatsappLink: waLink,
      adminEmail: ADMIN_EMAIL
    }
  });
});

app.get('/api/admin/applications', auth, (req, res) => {
  const apps = db.prepare('SELECT * FROM applications ORDER BY submittedAt DESC').all().map(rowToApp).map(a => ({ ...a, whatsappLink: waLinkForApp(a) }));
  res.json({ ok: true, applications: apps, config: { adminEmail: ADMIN_EMAIL, whatsappNumber: ADMIN_WHATSAPP_NUMBER, gmailConfigured: !!(GMAIL_USER && GMAIL_APP_PASSWORD) } });
});

app.post('/api/admin/applications/:id/status', auth, async (req, res) => {
  const { id } = req.params;
  const status = clean(req.body.status);
  if (!['accepted', 'rejected', 'pending'].includes(status)) return res.status(400).json({ error: 'Invalid status' });

  const appEntry = rowToApp(db.prepare('SELECT * FROM applications WHERE id = ?').get(id));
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
      await sendAcceptanceEmail(appEntry);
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
      await sendRejectionEmail(appEntry);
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

  res.json({ ok: true, application: { ...appEntry, whatsappLink: waLinkForApp(appEntry) }, emailSent, emailError, emailType });
});

app.post('/api/admin/applications/:id/resend-email', auth, async (req, res) => {
  const appEntry = rowToApp(db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id));
  if (!appEntry) return res.status(404).json({ error: 'Not found' });
  const requested = clean(req.body.type);
  const emailType = requested === 'acceptance' || requested === 'rejection'
    ? requested
    : (appEntry.status === 'rejected' ? 'rejection' : 'acceptance');
  const sentAtKey = emailType === 'rejection' ? 'rejectionEmailSentAt' : 'acceptanceEmailSentAt';
  const errorKey = emailType === 'rejection' ? 'rejectionEmailError' : 'acceptanceEmailError';
  try {
    if (emailType === 'rejection') await sendRejectionEmail(appEntry);
    else await sendAcceptanceEmail(appEntry);
    appEntry[sentAtKey] = new Date().toISOString();
    appEntry[errorKey] = null;
    appEntry.updatedAt = new Date().toISOString();
    const params = { id: appEntry.id, updatedAt: appEntry.updatedAt };
    params[sentAtKey] = appEntry[sentAtKey];
    params[errorKey] = appEntry[errorKey];
    db.prepare(`UPDATE applications SET ${sentAtKey}=@${sentAtKey}, ${errorKey}=@${errorKey}, updatedAt=@updatedAt WHERE id=@id`).run(params);
    res.json({ ok: true, emailType, application: { ...appEntry, whatsappLink: waLinkForApp(appEntry) } });
  } catch (err) {
    appEntry[errorKey] = err.message || String(err);
    appEntry.updatedAt = new Date().toISOString();
    const params = { id: appEntry.id, updatedAt: appEntry.updatedAt };
    params[errorKey] = appEntry[errorKey];
    db.prepare(`UPDATE applications SET ${errorKey}=@${errorKey}, updatedAt=@updatedAt WHERE id=@id`).run(params);
    res.status(500).json({ error: appEntry[errorKey] });
  }
});

app.get('/api/admin/config', auth, (req, res) => {
  res.json({ ok: true, adminEmail: ADMIN_EMAIL, whatsappNumber: ADMIN_WHATSAPP_NUMBER, gmailConfigured: !!(GMAIL_USER && GMAIL_APP_PASSWORD), siteUrl: SITE_URL });
});

// Public configuration: Event Mode, published initiatives and editable copy.
app.get('/api/public-config', (_req, res) => {
  const events = db.prepare("SELECT * FROM events WHERE status = 'published' ORDER BY createdAt DESC").all().map(publicEvent);
  const mode = getEventMode();
  res.json({
    ok: true,
    eventMode: {
      enabled: !!mode.enabled,
      title: mode.title || '',
      description: mode.description || '',
      intro: mode.intro || '',
      initiativeId: mode.initiativeId || '',
      updatedAt: mode.updatedAt || ''
    },
    events,
    content: getContent(),
    contact: { whatsappNumber: ADMIN_WHATSAPP_NUMBER }
  });
});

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
  db.prepare('INSERT INTO ratings (id, clientId, rating, note, page, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?)')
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

app.get('/api/admin/event-mode', auth, (_req, res) => {
  res.json({ ok: true, eventMode: getEventMode() });
});

app.post('/api/admin/event-mode', auth, (req, res) => {
  const current = getEventMode();
  const raw = req.body.enabled;
  const enabled = raw === true || String(raw) === 'true' || String(raw) === 'yes'
    ? true
    : (raw === false || String(raw) === 'false' || String(raw) === 'no' ? false : !!current.enabled);
  const next = {
    enabled,
    title: req.body.title != null ? clean(req.body.title).slice(0, 140) : current.title,
    description: req.body.description != null ? clean(req.body.description).slice(0, 1200) : current.description,
    intro: req.body.intro != null ? clean(req.body.intro).slice(0, 800) : current.intro,
    initiativeId: req.body.initiativeId != null ? clean(req.body.initiativeId).slice(0, 80) : current.initiativeId,
    updatedAt: new Date().toISOString()
  };
  setSetting('eventMode', next);
  res.json({ ok: true, eventMode: next });
});

app.get('/api/admin/events', auth, (_req, res) => {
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

app.get('/api/admin/content', auth, (_req, res) => {
  res.json({ ok: true, content: getContent() });
});

app.post('/api/admin/content', auth, (req, res) => {
  const input = req.body.content && typeof req.body.content === 'object' ? req.body.content : req.body;
  const next = getContent();
  CONTENT_KEYS.forEach(key => {
    if (Object.prototype.hasOwnProperty.call(input, key)) next[key] = clean(input[key]).slice(0, /Lead$/.test(key) ? 600 : 160);
  });
  setSetting('content', next);
  res.json({ ok: true, content: next });
});

app.post('/api/admin/applications/:id/notes', auth, (req, res) => {
  const notes = clean(req.body.notes).slice(0, 2000);
  const updatedAt = new Date().toISOString();
  const result = db.prepare('UPDATE applications SET adminNotes = ?, updatedAt = ? WHERE id = ?').run(notes, updatedAt, req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Not found' });
  const appEntry = rowToApp(db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id));
  res.json({ ok: true, application: { ...appEntry, whatsappLink: waLinkForApp(appEntry) } });
});

app.post('/api/admin/password', auth, (req, res) => {
  const next = clean(req.body.newPassword);
  if (next.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(next, salt, 32).toString('hex');
  setSetting('adminPasswordHash', `${salt}:${hash}`);
  res.json({ ok: true });
});

// Health check for hosting platforms
app.get('/healthz', (_req, res) => res.json({ ok: true }));

// Static files (public only - never expose .env, server, data)
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

app.listen(PORT, () => {
  console.log(`HEAVEN server running at ${SITE_URL}`);
  console.log(`Admin dashboard: ${SITE_URL}/admin.html`);
  console.log(`WhatsApp notify number: ${ADMIN_WHATSAPP_NUMBER}`);
  console.log(`Admin email: ${ADMIN_EMAIL}`);
  console.log(`Gmail configured: ${!!(GMAIL_USER && GMAIL_APP_PASSWORD)}`);
});
