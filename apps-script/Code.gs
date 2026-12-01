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
const HEADERS = ['id','name','number','age','email','experience','experienceDetails','more','status','submittedAt','updatedAt','acceptedAt','rejectedAt','acceptanceEmailSentAt','acceptanceEmailError','city','availability','hearAbout','skills','contactPreference','consent','rejectionEmailSentAt','rejectionEmailError'];

// Visitor ratings live in their own tab so application rows are never touched.
const RATINGS_SHEET_NAME = 'Ratings';
const RATING_HEADERS = ['id','clientId','rating','note','page','createdAt','updatedAt'];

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

function ensureHeaders_(sheet, headers) {
  const list = headers || HEADERS;
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(list);
    sheet.setFrozenRows(1);
    return;
  }
  const width = Math.max(sheet.getLastColumn(), list.length);
  const current = sheet.getRange(1, 1, 1, width).getValues()[0].map(v => String(v || '').trim());
  const missing = list.filter(h => !current.includes(h));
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
  getRatingsSheet_();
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

function getRatingsSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(RATINGS_SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(RATINGS_SHEET_NAME);
  ensureHeaders_(sheet, RATING_HEADERS);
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

function escapeHtml_(str) {
  return String(str || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function emailShell_(preheader, content) {
  return '<div style="margin:0;padding:0;background:#f4f6f8;">'
    + '<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">' + escapeHtml_(preheader) + '</div>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f8;padding:32px 12px;">'
    + '<tr><td align="center">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 12px 34px rgba(7,26,50,0.08);font-family:Arial,Helvetica,sans-serif;color:#0b2035;">'
    + '<tr><td style="background:#071a32;padding:30px 34px;text-align:center;">'
    + '<img src="https://eyad123-321.github.io/heaven-volunteer-site/assets/logo.jpg" alt="HEAVEN" width="72" height="72" style="width:72px;height:72px;border-radius:50%;border:3px solid #f2c46b;display:block;margin:0 auto 12px;">'
    + '<div style="color:#ffffff;font-family:Georgia,serif;font-size:24px;letter-spacing:2px;">HEAVEN</div>'
    + '<div style="color:#f2c46b;font-size:11px;letter-spacing:2px;text-transform:uppercase;margin-top:4px;">Volunteer Family</div>'
    + '</td></tr>'
    + '<tr><td style="padding:34px;line-height:1.75;font-size:15px;">' + content + '</td></tr>'
    + '<tr><td style="background:#071a32;padding:22px 34px;text-align:center;color:rgba(255,255,255,0.6);font-size:12px;line-height:1.7;">'
    + 'With love,<br><strong style="color:#f2c46b;font-size:14px;">The HEAVEN Team</strong>'
    + '<div style="margin-top:12px;font-size:11px;">Questions? Message us on WhatsApp: <a href="https://wa.me/201223572301" style="color:#4fb3ee;text-decoration:none;">01223572301</a></div>'
    + '<div style="margin-top:4px;font-size:10px;color:rgba(255,255,255,0.32);">Small acts of kindness. Big moments of happiness.</div>'
    + '</td></tr>'
    + '</table></td></tr></table></div>';
}

function stepHtml_(num, title, text) {
  return '<div style="margin:0 0 14px;padding:14px 16px;background:#f7f9fc;border-left:3px solid #2479c9;border-radius:8px;">'
    + '<div style="font-weight:700;color:#071a32;font-size:14px;">' + num + '. ' + escapeHtml_(title) + '</div>'
    + '<div style="color:#35506a;font-size:13px;margin-top:4px;">' + escapeHtml_(text) + '</div></div>';
}

function sendAcceptanceEmail_(app) {
  const name = clean_(app.name) || 'there';
  const subject = 'Welcome to the HEAVEN family 💙';
  const body = [
    'Dear ' + name + ',',
    '',
    'Thank you for applying to volunteer with HEAVEN. We read your application with care, and we are delighted to tell you that you have been accepted into our volunteer family.',
    '',
    'What happens next:',
    '1. We will contact you on ' + (app.number || 'your number') + ' through your preferred method (' + (app.contactPreference || 'the method you chose') + ') to introduce ourselves and answer any questions.',
    '2. Together, we will find the role and visit times that fit your availability and the kind of help you feel drawn to.',
    '3. Before your first visit, we will share all the details you need — where to go, who to meet and what to expect.',
    '',
    'A small reminder: you do not need to be perfect. Bring your kindness, your patience and an open heart — that is more than enough.',
    '',
    'If you have any questions before we speak, message us on WhatsApp: 01223572301.',
    '',
    'With love,',
    'The HEAVEN Team'
  ].join('\n');

  const content = '<p style="margin:0 0 18px;font-size:16px;color:#071a32;font-weight:700;">Welcome to the family, ' + escapeHtml_(name) + ' 💙</p>'
    + '<p style="margin:0 0 16px;">Thank you for applying to volunteer with HEAVEN. We read your application with care, and we are <strong>delighted to tell you that you have been accepted</strong> into our volunteer family.</p>'
    + '<div style="background:#fff8ea;border:1px solid #f2c46b;border-radius:10px;padding:14px 16px;margin:0 0 22px;color:#7a5a15;font-size:13px;">✨ Your kindness is exactly what the people we visit need most.</div>'
    + '<h3 style="color:#071a32;font-size:15px;margin:0 0 12px;">What happens next</h3>'
    + stepHtml_(1, 'We will contact you', 'On ' + clean_(app.number || 'your number') + ' via ' + clean_(app.contactPreference || 'your preferred method') + ', to introduce ourselves and answer anything on your mind.')
    + stepHtml_(2, 'We will find your fit', 'Together we will choose a role and visit times that respect your availability and the kind of help you enjoy.')
    + stepHtml_(3, 'Your first visit', 'We will send you everything you need — location, who to meet and what to expect — so you can arrive with confidence.')
    + '<p style="margin:22px 0 0;color:#35506a;font-size:13px;">A small reminder: you do not need to be perfect. Bring your kindness, your patience and an open heart — that is more than enough.</p>'
    + '<p style="margin:16px 0 0;color:#35506a;font-size:13px;">Questions before we speak? Message us on WhatsApp: <a href="https://wa.me/201223572301" style="color:#2479c9;text-decoration:none;">01223572301</a>.</p>';

  GmailApp.sendEmail(app.email, subject, body, { htmlBody: emailShell_('You are in — welcome to the HEAVEN family.', content), name: 'HEAVEN' });
}

function sendRejectionEmail_(app) {
  const name = clean_(app.name) || 'there';
  const subject = 'An update on your HEAVEN volunteer application';
  const body = [
    'Dear ' + name + ',',
    '',
    'Thank you for taking the time to apply to volunteer with HEAVEN. We genuinely read every application with care, and we want to be honest and respectful with you about our decision.',
    '',
    'Unfortunately, we are not able to offer you a place in the team at this time. This is not a judgement of your character or your kindness. It usually comes down to practical limits — the number of volunteers we can currently coordinate, timing, or the specific roles available right now.',
    '',
    'Please know that this does not erase the value of what you offered. A kind heart is always welcome in our wider community, and circumstances can change. We would be glad for you to apply again in the future or simply stay in touch.',
    '',
    'If you would like to ask anything, or if you would like us to keep you in mind for a future opening, message us on WhatsApp: 01223572301. We read every message.',
    '',
    'Thank you again for your generosity and for wanting to make someone smile.',
    '',
    'With love,',
    'The HEAVEN Team'
  ].join('\n');

  const content = '<p style="margin:0 0 18px;font-size:16px;color:#071a32;font-weight:700;">Dear ' + escapeHtml_(name) + ',</p>'
    + '<p style="margin:0 0 16px;">Thank you for taking the time to apply to volunteer with HEAVEN. We genuinely read every application with care, and we want to be honest and respectful with you about our decision.</p>'
    + '<div style="background:#f7f9fc;border-left:3px solid #6a8095;border-radius:8px;padding:16px 18px;margin:0 0 20px;">'
    + '<strong style="color:#071a32;font-size:14px;">Unfortunately, we are not able to offer you a place at this time.</strong>'
    + '<div style="color:#35506a;font-size:13px;margin-top:6px;">This is not a judgement of your character or your kindness. It usually comes down to practical limits — team capacity, timing, or the specific roles available right now.</div>'
    + '</div>'
    + '<p style="margin:0 0 14px;">Please know that this does not erase the value of what you offered. A kind heart is always welcome in our wider community, and circumstances can change. We would be glad for you to apply again in the future.</p>'
    + '<h3 style="color:#071a32;font-size:15px;margin:20px 0 12px;">If you would like to stay in touch</h3>'
    + stepHtml_(1, 'Message us on WhatsApp', 'Ask us anything, or let us know you would like to be considered for a future opening: 01223572301.')
    + stepHtml_(2, 'Apply again anytime', 'When your circumstances or availability change, we would be happy to read a new application from you.')
    + '<p style="margin:22px 0 0;color:#35506a;font-size:13px;">Thank you again for your generosity and for wanting to make someone smile.</p>';

  GmailApp.sendEmail(app.email, subject, body, { htmlBody: emailShell_('Thank you for applying — an update from HEAVEN.', content), name: 'HEAVEN' });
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
    acceptanceEmailError: '',
    rejectionEmailSentAt: '',
    rejectionEmailError: ''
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

function findRatingRow_(sheet, clientId) {
  if (!clientId) return -1;
  const last = sheet.getLastRow();
  if (last < 2) return -1;
  const ids = sheet.getRange(2, 2, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(clientId)) return i + 2;
  }
  return -1;
}

function cleanPage_(value) {
  const page = clean_(value).slice(0, 300);
  return /^https?:\/\//i.test(page) ? page : '';
}

/**
 * Public: one visitor's rating. The same browser updates its own row instead of
 * creating duplicates, so "Update my rating" stays a single entry.
 * Only stars, the optional note, the page and timestamps are stored.
 */
function handleRating_(body) {
  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return json_({ ok: false, error: 'Rating must be a whole number from 1 to 5.' });
  }
  const note = clean_(body.note).slice(0, 280);
  const page = cleanPage_(body.page);
  const clientId = clean_(body.clientId).slice(0, 80) || Utilities.getUuid();
  const now = new Date().toISOString();
  const sheet = getRatingsSheet_();
  const row = findRatingRow_(sheet, clientId);
  if (row !== -1) {
    const existing = sheet.getRange(row, 1, 1, RATING_HEADERS.length).getValues()[0];
    existing[1] = clientId;
    existing[2] = rating;
    existing[3] = note;
    existing[4] = page;
    existing[6] = now;
    sheet.getRange(row, 1, 1, RATING_HEADERS.length).setValues([existing]);
    return json_({ ok: true, updated: true });
  }
  sheet.appendRow([Utilities.getUuid(), clientId, rating, note, page, now, now]);
  return json_({ ok: true });
}

/** Admin only: latest ratings plus an average and star breakdown. */
function handleRatings_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const sheet = getRatingsSheet_();
  const values = sheet.getDataRange().getValues();
  const ratings = values.slice(1).map(r => ({
    id: r[0] || '',
    rating: Number(r[2] || 0),
    note: r[3] || '',
    page: r[4] || '',
    createdAt: r[5] || r[6] || ''
  })).filter(r => r.rating >= 1 && r.rating <= 5);
  ratings.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const count = ratings.length;
  const total = ratings.reduce((sum, r) => sum + r.rating, 0);
  const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  ratings.forEach(r => { breakdown[r.rating] += 1; });
  return json_({
    ok: true,
    ratings: ratings.slice(0, 200),
    summary: { count, average: count ? Math.round((total / count) * 10) / 10 : 0, breakdown }
  });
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
  let emailSent = false, emailError = null, emailType = '';
  if (status === 'accepted') {
    emailType = 'acceptance';
    try {
      sendAcceptanceEmail_(app);
      emailSent = true;
      app.acceptanceEmailSentAt = new Date().toISOString();
      app.acceptanceEmailError = '';
    } catch (err) {
      emailError = err.message || String(err);
      app.acceptanceEmailError = emailError;
    }
  } else if (status === 'rejected') {
    emailType = 'rejection';
    try {
      sendRejectionEmail_(app);
      emailSent = true;
      app.rejectionEmailSentAt = new Date().toISOString();
      app.rejectionEmailError = '';
    } catch (err) {
      emailError = err.message || String(err);
      app.rejectionEmailError = emailError;
    }
  }
  sheet.getRange(row, 1, 1, HEADERS.length).setValues([objectToRow_(app)]);
  return json_({ ok: true, application: { ...app, whatsappLink: waLinkForApp_(app, auth.cfg.whatsappNumber) }, emailSent, emailError, emailType });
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
  const requested = clean_(body.type);
  const emailType = requested === 'acceptance' || requested === 'rejection'
    ? requested
    : (app.status === 'rejected' ? 'rejection' : 'acceptance');
  try {
    if (emailType === 'rejection') sendRejectionEmail_(app);
    else sendAcceptanceEmail_(app);
    const sentAtKey = emailType === 'rejection' ? 'rejectionEmailSentAt' : 'acceptanceEmailSentAt';
    const errorKey = emailType === 'rejection' ? 'rejectionEmailError' : 'acceptanceEmailError';
    app[sentAtKey] = new Date().toISOString();
    app[errorKey] = '';
    app.updatedAt = new Date().toISOString();
    sheet.getRange(row, 1, 1, HEADERS.length).setValues([objectToRow_(app)]);
    return json_({ ok: true, emailType, application: { ...app, whatsappLink: waLinkForApp_(app, auth.cfg.whatsappNumber) } });
  } catch (err) {
    const errorKey = emailType === 'rejection' ? 'rejectionEmailError' : 'acceptanceEmailError';
    app[errorKey] = err.message || String(err);
    app.updatedAt = new Date().toISOString();
    sheet.getRange(row, 1, 1, HEADERS.length).setValues([objectToRow_(app)]);
    return json_({ ok: false, error: app[errorKey] });
  }
}

function doPost(e) {
  try {
    const body = parseBody_(e);
    const action = clean_(body.action || (e.parameter && e.parameter.action));
    if (action === 'submit') return handleSubmit_(body);
    if (action === 'rating') return handleRating_(body);
    if (action === 'ratings') return handleRatings_(body);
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
    if (action === 'ratings') return handleRatings_(p);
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
