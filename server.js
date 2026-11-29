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
  consent: 'TEXT NOT NULL DEFAULT \'\''
};
const existingColumns = new Set(db.prepare('PRAGMA table_info(applications)').all().map(r => r.name));
Object.entries(EXTRA_COLUMNS).forEach(([column, definition]) => {
  if (!existingColumns.has(column)) db.exec(`ALTER TABLE applications ADD COLUMN ${column} ${definition}`);
});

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
    const raw = fs.readFileSync(src, 'utf8');
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr) || arr.length === 0) return;
    const insert = db.prepare(`INSERT OR IGNORE INTO applications
      (id,name,number,age,email,experience,experienceDetails,more,status,submittedAt,updatedAt,acceptedAt,rejectedAt,acceptanceEmailSentAt,acceptanceEmailError)
      VALUES (@id,@name,@number,@age,@email,@experience,@experienceDetails,@more,@status,@submittedAt,@updatedAt,@acceptedAt,@rejectedAt,@acceptanceEmailSentAt,@acceptanceEmailError)`);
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

function auth(req, res, next) {
  const pass = req.header('x-admin-password') || '';
  if (!ADMIN_PASSWORD) return next();
  if (pass !== ADMIN_PASSWORD) return res.status(401).json({ error: 'Unauthorized' });
  next();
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

async function sendAcceptanceEmail(app) {
  const mailer = getMailer();
  if (!mailer) throw new Error('Gmail is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in .env.');
  const subject = 'Welcome to HEAVEN - You are accepted!';
  const text = `Hi ${app.name},\n\nWe are so happy that you were willing to help us, and we are excited to tell you that we accepted you as a part of our HEAVEN family.\n\nWe will contact you on your number (${app.number}) as soon as you see this message to tell you more details.\n\nThank you for your kind heart and for wanting to make people smile.\n\nWith love,\nHEAVEN Team`;
  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.7;color:#18324a;max-width:640px;margin:0 auto;padding:24px">
      <h2 style="color:#071a32;margin-bottom:8px">Welcome to HEAVEN ✨</h2>
      <p>Hi ${escapeHtml(app.name)},</p>
      <p>We are so happy that you were willing to help us, and we are excited to tell you that we accepted you as a part of our <strong>HEAVEN family</strong>.</p>
      <p>We will contact you on your number <strong>${escapeHtml(app.number)}</strong> as soon as you see this message to tell you more details.</p>
      <p>Thank you for your kind heart and for wanting to make people smile.</p>
      <p style="margin-top:24px">With love,<br><strong>HEAVEN Team</strong></p>
    </div>`;
  await mailer.sendMail({ from: `"HEAVEN" <${GMAIL_USER}>`, to: app.email, subject, text, html });
}

function escapeHtml(str='') {
  return String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

// API
app.post('/api/applications', rateLimitSubmit, (req, res) => {
  const v = validatePayload(req.body);
  if (!v.ok) return res.status(400).json({ error: 'Validation failed', errors: v.errors });

  const now = new Date().toISOString();
  const appEntry = {
    id: crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex'),
    ...v.data,
    status: 'pending', // pending | accepted | rejected
    submittedAt: now,
    updatedAt: now,
    acceptedAt: null,
    rejectedAt: null,
    acceptanceEmailSentAt: null,
    acceptanceEmailError: null
  };

  db.prepare(`INSERT INTO applications
    (id,name,number,age,email,experience,experienceDetails,more,city,availability,hearAbout,skills,contactPreference,consent,status,submittedAt,updatedAt,acceptedAt,rejectedAt,acceptanceEmailSentAt,acceptanceEmailError)
    VALUES (@id,@name,@number,@age,@email,@experience,@experienceDetails,@more,@city,@availability,@hearAbout,@skills,@contactPreference,@consent,@status,@submittedAt,@updatedAt,@acceptedAt,@rejectedAt,@acceptanceEmailSentAt,@acceptanceEmailError)`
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
  if (status === 'accepted') {
    try {
      await sendAcceptanceEmail(appEntry);
      emailSent = true;
      appEntry.acceptanceEmailSentAt = new Date().toISOString();
      appEntry.acceptanceEmailError = null;
    } catch (err) {
      emailError = err.message || String(err);
      appEntry.acceptanceEmailError = emailError;
    }
  }

  db.prepare(`UPDATE applications SET
    status=@status, updatedAt=@updatedAt, acceptedAt=@acceptedAt, rejectedAt=@rejectedAt,
    acceptanceEmailSentAt=@acceptanceEmailSentAt, acceptanceEmailError=@acceptanceEmailError
    WHERE id=@id`).run(appEntry);

  res.json({ ok: true, application: { ...appEntry, whatsappLink: waLinkForApp(appEntry) }, emailSent, emailError });
});

app.post('/api/admin/applications/:id/resend-email', auth, async (req, res) => {
  const appEntry = rowToApp(db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id));
  if (!appEntry) return res.status(404).json({ error: 'Not found' });
  try {
    await sendAcceptanceEmail(appEntry);
    appEntry.acceptanceEmailSentAt = new Date().toISOString();
    appEntry.acceptanceEmailError = null;
    appEntry.updatedAt = new Date().toISOString();
    db.prepare('UPDATE applications SET acceptanceEmailSentAt=@acceptanceEmailSentAt, acceptanceEmailError=@acceptanceEmailError, updatedAt=@updatedAt WHERE id=@id').run(appEntry);
    res.json({ ok: true, application: { ...appEntry, whatsappLink: waLinkForApp(appEntry) } });
  } catch (err) {
    appEntry.acceptanceEmailError = err.message || String(err);
    appEntry.updatedAt = new Date().toISOString();
    db.prepare('UPDATE applications SET acceptanceEmailError=@acceptanceEmailError, updatedAt=@updatedAt WHERE id=@id').run(appEntry);
    res.status(500).json({ error: appEntry.acceptanceEmailError });
  }
});

app.get('/api/admin/config', auth, (req, res) => {
  res.json({ ok: true, adminEmail: ADMIN_EMAIL, whatsappNumber: ADMIN_WHATSAPP_NUMBER, gmailConfigured: !!(GMAIL_USER && GMAIL_APP_PASSWORD), siteUrl: SITE_URL });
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
