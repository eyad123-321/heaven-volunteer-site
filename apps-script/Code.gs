/**
 * HEAVEN Volunteer - Google Apps Script backend
 *
 * Setup:
 * 1. Create/open a Google Apps Script project (standalone or from a Sheet).
 * 2. Paste this file as Code.gs and add appsscript.json (Project Settings > Show manifest).
 * 3. Set Script Properties (Project Settings > Script properties):
 *    - ADMIN_PASSWORD        = your admin password
 *    - ADMIN_WHATSAPP_NUMBER = 201223572301
 *    - ADMIN_EMAIL           = eyad.mostafa.marzok@gmail.com
 *    - SHEET_ID              = (optional) Google Sheet ID. If omitted, setup() creates/uses a sheet automatically.
 * 4. Run setup() once and approve permissions.
 * 5. Deploy > New deployment > Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 6. Copy the /exec URL into public/config.js and docs/config.js as HEAVEN_API_URL.
 */

const SHEET_NAME = 'Applications';
// The first 15 columns are the original history. New fields are appended so existing rows are never changed.
const HEADERS = ['id','name','number','age','email','experience','experienceDetails','more','status','submittedAt','updatedAt','acceptedAt','rejectedAt','acceptanceEmailSentAt','acceptanceEmailError','city','availability','hearAbout','skills','contactPreference','consent'];

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const sheetId = clean_(props.getProperty('SHEET_ID') || '');
  if (sheetId) {
    try {
      return SpreadsheetApp.openById(sheetId);
    } catch (err) {
      throw new Error('Invalid SHEET_ID script property. Fix it or remove it and run setup().');
    }
  }

  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty('SHEET_ID', active.getId());
    return active;
  }

  const created = SpreadsheetApp.create('HEAVEN Applications');
  props.setProperty('SHEET_ID', created.getId());
  return created;
}

function ensureHeaders_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    return;
  }
  const width = Math.max(sheet.getLastColumn(), HEADERS.length);
  const current = sheet.getRange(1, 1, 1, width).getValues()[0].map(v => String(v || '').trim());
  const missing = HEADERS.filter(h => !current.includes(h));
  if (missing.length) {
    let col = Math.max(sheet.getLastColumn(), current.filter(Boolean).length) + 1;
    missing.forEach(h => { sheet.getRange(1, col++).setValue(h); });
  }
  sheet.setFrozenRows(1);
}

function setup() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SHEET_NAME);
  ensureHeaders_(sheet);
  PropertiesService.getScriptProperties().setProperty('SHEET_ID', ss.getId());
  return 'OK. Sheet URL: ' + ss.getUrl() + ' · Columns: ' + HEADERS.length;
}

function getSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SHEET_NAME);
  ensureHeaders_(sheet);
  return sheet;
}

function props_() { return PropertiesService.getScriptProperties(); }
function cfg_() {
  const p = props_();
  return {
    adminPassword: p.getProperty('ADMIN_PASSWORD') || '',
    whatsappNumber: (p.getProperty('ADMIN_WHATSAPP_NUMBER') || '201223572301').replace(/\D/g, ''),
    adminEmail: p.getProperty('ADMIN_EMAIL') || ''
  };
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function parseBody_(e) {
  try {
    if (e && e.postData && e.postData.contents) return JSON.parse(e.postData.contents);
  } catch (_) {}
  const p = (e && e.parameter) || {};
  if (p.payload) { try { return JSON.parse(p.payload); } catch (_) {} }
  return p;
}

function clean_(v) { return typeof v === 'string' ? v.trim() : (v == null ? '' : String(v).trim()); }

function cleanList_(v) {
  const arr = Array.isArray(v) ? v : String(v || '').split(',');
  return [...new Set(arr.map(clean_).filter(Boolean))].join(', ');
}

function validate_(body) {
  const errors = {};
  const name = clean_(body.name);
  const number = clean_(body.number);
  const ageRaw = clean_(body.age);
  const email = clean_(body.email).toLowerCase();
  const experience = clean_(body.experience);
  const experienceDetails = clean_(body.experienceDetails);
  const more = clean_(body.more);
  const city = clean_(body.city);
  const availability = clean_(body.availability);
  const hearAbout = clean_(body.hearAbout);
  const skills = cleanList_(body.skills);
  const contactPreference = clean_(body.contactPreference);
  const consent = clean_(body.consent);
  if (!name) errors.name = 'Name is required.';
  if (!number) errors.number = 'Number is required.';
  else if (!/^[0-9+\-\s()]{7,20}$/.test(number)) errors.number = 'Invalid number.';
  const age = Number(ageRaw);
  if (!ageRaw) errors.age = 'Age is required.';
  else if (!Number.isInteger(age) || age < 10 || age > 100) errors.age = 'Age must be 10-100.';
  if (!email) errors.email = 'Email is required.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Invalid email.';
  if (!['yes', 'no'].includes(experience)) errors.experience = 'Experience is required.';
  if (experience === 'yes' && !experienceDetails) errors.experienceDetails = 'Experience details required.';
  // New questions are enforced in the browser. Keeping them optional here protects older cached forms.
  return {
    ok: Object.keys(errors).length === 0,
    errors,
    data: {
      name, number, age, email,
      experience, experienceDetails: experience === 'yes' ? experienceDetails : '', more,
      city, availability, hearAbout, skills, contactPreference, consent
    }
  };
}

function rowsToObjects_(values) {
  const [hdr, ...rows] = values;
  return rows.map(r => {
    const o = {};
    hdr.forEach((h, i) => o[h] = r[i]);
    o.age = Number(o.age);
    return o;
  }).filter(o => o.id);
}

function findRowIndexById_(sheet, id) {
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(id)) return i + 1;
  }
  return -1;
}

function objectToRow_(obj) {
  return HEADERS.map(h => obj[h] == null ? '' : obj[h]);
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

function appExtra_(app) {
  const parsed = extraFromMore_(app);
  return {
    message: app.message || parsed.message,
    city: app.city || parsed.city,
    availability: app.availability || parsed.availability,
    hearAbout: app.hearAbout || parsed.hearAbout,
    skills: app.skills || parsed.skills,
    contactPreference: app.contactPreference || parsed.contactPreference,
    consent: app.consent || parsed.consent
  };
}

function formatDetails_(app) {
  const x = appExtra_(app);
  return [
    'HEAVEN Volunteer Application',
    'Name: ' + app.name,
    'Number: ' + app.number,
    'Age: ' + app.age,
    'Email: ' + app.email,
    'City / area: ' + (x.city || '-'),
    'Availability: ' + (x.availability || '-'),
    'Preferred contact: ' + (x.contactPreference || '-'),
    'Skills: ' + (x.skills || '-'),
    'Heard about us: ' + (x.hearAbout || '-'),
    'Experience: ' + (app.experience === 'yes' ? 'Yes' : 'No'),
    'Experience details: ' + (app.experience === 'yes' ? (app.experienceDetails || '-') : '-'),
    'About them: ' + (x.message || '-'),
    'Submitted: ' + app.submittedAt,
    'Status: ' + app.status,
    'ID: ' + app.id
  ].join('\n');
}

function waLinkForApp_(app, whatsappNumber) {
  const text = encodeURIComponent(formatDetails_(app) + '\n\nPlease confirm or reject this volunteer in the HEAVEN admin dashboard.');
  return 'https://wa.me/' + whatsappNumber + '?text=' + text;
}

function requireAdmin_(body) {
  const cfg = cfg_();
  const pass = clean_(body.password || body.adminPassword || '');
  if (!cfg.adminPassword) return { ok: true, cfg };
  if (pass !== cfg.adminPassword) return { ok: false, error: 'Unauthorized' };
  return { ok: true, cfg };
}

function sendAcceptanceEmail_(app) {
  const subject = 'Welcome to HEAVEN - You are accepted!';
  const body = `Hi ${app.name},\n\nWe are so happy that you were willing to help us, and we are excited to tell you that we accepted you as a part of our HEAVEN family.\n\nWe will contact you on your number (${app.number}) as soon as you see this message to tell you more details.\n\nThank you for your kind heart and for wanting to make people smile.\n\nWith love,\nHEAVEN Team`;
  const html = `<div style="font-family:Arial,sans-serif;line-height:1.7;color:#18324a;max-width:640px;margin:0 auto;padding:24px">
    <h2 style="color:#071A32;margin-bottom:8px">Welcome to HEAVEN</h2>
    <p>Hi ${escapeHtml_(app.name)},</p>
    <p>We are so happy that you were willing to help us, and we are excited to tell you that we accepted you as a part of our <strong>HEAVEN family</strong>.</p>
    <p>We will contact you on your number <strong>${escapeHtml_(app.number)}</strong> as soon as you see this message to tell you more details.</p>
    <p>Thank you for your kind heart and for wanting to make people smile.</p>
    <p style="margin-top:24px">With love,<br><strong>HEAVEN Team</strong></p>
  </div>`;
  GmailApp.sendEmail(app.email, subject, body, { htmlBody: html, name: 'HEAVEN' });
}

function escapeHtml_(str) {
  return String(str || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function handleSubmit_(body) {
  const v = validate_(body);
  if (!v.ok) return json_({ ok: false, error: 'Validation failed', errors: v.errors });
  const now = new Date().toISOString();
  const app = {
    id: Utilities.getUuid(),
    ...v.data,
    status: 'pending',
    submittedAt: now,
    updatedAt: now,
    acceptedAt: '',
    rejectedAt: '',
    acceptanceEmailSentAt: '',
    acceptanceEmailError: ''
  };
  const sheet = getSheet_();
  sheet.appendRow(objectToRow_(app));
  const cfg = cfg_();
  const waLink = waLinkForApp_(app, cfg.whatsappNumber);
  return json_({ ok: true, application: app, notify: { whatsappNumber: cfg.whatsappNumber, whatsappLink: waLink, adminEmail: cfg.adminEmail } });
}

function handleList_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const sheet = getSheet_();
  const values = sheet.getDataRange().getValues();
  const apps = rowsToObjects_(values).reverse().map(a => ({ ...a, whatsappLink: waLinkForApp_(a, auth.cfg.whatsappNumber) }));
  return json_({ ok: true, applications: apps, config: { adminEmail: auth.cfg.adminEmail, whatsappNumber: auth.cfg.whatsappNumber, gmailConfigured: true } });
}

function handleSetStatus_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const id = clean_(body.id);
  const status = clean_(body.status);
  if (!['accepted','rejected','pending'].includes(status)) return json_({ ok: false, error: 'Invalid status' });
  const sheet = getSheet_();
  const row = findRowIndexById_(sheet, id);
  if (row === -1) return json_({ ok: false, error: 'Not found' });
  const values = sheet.getRange(row, 1, 1, HEADERS.length).getValues()[0];
  const app = {};
  HEADERS.forEach((h,i) => app[h] = values[i]);
  app.age = Number(app.age);
  app.status = status;
  app.updatedAt = new Date().toISOString();
  if (status === 'accepted') app.acceptedAt = app.acceptedAt || new Date().toISOString();
  if (status === 'rejected') app.rejectedAt = app.rejectedAt || new Date().toISOString();
  if (status === 'pending') { app.acceptedAt = ''; app.rejectedAt = ''; }
  let emailSent = false, emailError = null;
  if (status === 'accepted') {
    try {
      sendAcceptanceEmail_(app);
      emailSent = true;
      app.acceptanceEmailSentAt = new Date().toISOString();
      app.acceptanceEmailError = '';
    } catch (err) {
      emailError = err.message || String(err);
      app.acceptanceEmailError = emailError;
    }
  }
  sheet.getRange(row, 1, 1, HEADERS.length).setValues([objectToRow_(app)]);
  return json_({ ok: true, application: { ...app, whatsappLink: waLinkForApp_(app, auth.cfg.whatsappNumber) }, emailSent, emailError });
}

function handleResendEmail_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const id = clean_(body.id);
  const sheet = getSheet_();
  const row = findRowIndexById_(sheet, id);
  if (row === -1) return json_({ ok: false, error: 'Not found' });
  const values = sheet.getRange(row, 1, 1, HEADERS.length).getValues()[0];
  const app = {};
  HEADERS.forEach((h,i) => app[h] = values[i]);
  app.age = Number(app.age);
  try {
    sendAcceptanceEmail_(app);
    app.acceptanceEmailSentAt = new Date().toISOString();
    app.acceptanceEmailError = '';
    app.updatedAt = new Date().toISOString();
    sheet.getRange(row, 1, 1, HEADERS.length).setValues([objectToRow_(app)]);
    return json_({ ok: true, application: { ...app, whatsappLink: waLinkForApp_(app, auth.cfg.whatsappNumber) } });
  } catch (err) {
    app.acceptanceEmailError = err.message || String(err);
    app.updatedAt = new Date().toISOString();
    sheet.getRange(row, 1, 1, HEADERS.length).setValues([objectToRow_(app)]);
    return json_({ ok: false, error: app.acceptanceEmailError });
  }
}

function doPost(e) {
  try {
    const body = parseBody_(e);
    const action = clean_(body.action || (e.parameter && e.parameter.action));
    if (action === 'submit') return handleSubmit_(body);
    if (action === 'setStatus') return handleSetStatus_(body);
    if (action === 'resendEmail') return handleResendEmail_(body);
    if (action === 'list') return handleList_(body);
    return json_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return json_({ ok: false, error: err.message || String(err) });
  }
}

function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    const action = clean_(p.action);
    if (action === 'list') return handleList_(p);
    if (action === 'config') {
      const auth = requireAdmin_(p);
      if (!auth.ok) return json_({ ok: false, error: auth.error });
      return json_({ ok: true, adminEmail: auth.cfg.adminEmail, whatsappNumber: auth.cfg.whatsappNumber, gmailConfigured: true });
    }
    if (action === 'ping') return json_({ ok: true, service: 'HEAVEN' });
    return json_({ ok: true, service: 'HEAVEN', message: 'Use POST action=submit or admin actions with password.' });
  } catch (err) {
    return json_({ ok: false, error: err.message || String(err) });
  }
}
