/**
 * HEAVEN Volunteer - Google Apps Script backend
 *
 * Setup:
 * 1. Create/open a Google Apps Script project (standalone or from a Sheet).
 * 2. Paste this file as Code.gs and add appsscript.json (Project Settings > Show manifest).
 * 3. Set Script Properties (Project Settings > Script properties):
 *    - ADMIN_PASSWORD        = (run setAdminPassword('your-password') once in the editor)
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
const HEADERS = ['id','name','number','age','email','experience','experienceDetails','more','status','submittedAt','updatedAt','acceptedAt','rejectedAt','acceptanceEmailSentAt','acceptanceEmailError','city','availability','hearAbout','skills','contactPreference','consent','rejectionEmailSentAt','rejectionEmailError','eventParticipationEnabled','eventParticipationChoice','eventId','eventInterest','eventAvailability','eventResponseDetails','adminNotes'];

// Visitor ratings live in their own tab so application rows are never touched.
const RATINGS_SHEET_NAME = 'Ratings';
const RATING_HEADERS = ['id','clientId','rating','note','page','createdAt','updatedAt'];

// Pass-it-on sparks live in their own tab with pre-moderation.
const SPARKS_SHEET_NAME = 'Sparks';
const SPARK_HEADERS = ['id','message','author','status','clientId','createdAt','updatedAt'];

// Event Mode, website content and initiatives live in their own tabs.
const SETTINGS_SHEET_NAME = 'Settings';
const SETTINGS_HEADERS = ['key','value','updatedAt'];
const EVENTS_SHEET_NAME = 'Events';
const EVENT_HEADERS = ['id','title','description','location','date','status','imageUrl','createdAt','updatedAt'];
const EVENT_REGISTRATIONS_SHEET_NAME = 'EventRegisters';
const EVENT_REGISTRATION_HEADERS = ['id','eventId','eventTitle','name','email','motivation','hobbies','details','age','city','phone','availability','consent','status','submittedAt','updatedAt'];

const DEFAULT_EVENT_MODE = {
  enabled: false,
  title: 'Hospital Companion Initiative',
  description: 'Spend time with patients, offer companionship and help create positive moments during approved hospital visits.',
  intro: 'Beyond growing together, we believe in helping others have a better life. Join us in creating meaningful moments for people who need support.',
  initiativeId: ''
};

const CONTENT_KEYS = [
  'heroTitle','heroLead','philosophyTitle','philosophyLead',
  'opportunitiesTitle','opportunitiesLead','impactTitle','impactLead',
  'joinTitle','joinLead','contactEmail'
];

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
  getSparksSheet_();
  getSettingsSheet_();
  getEventsSheet_();
  getEventRegistrationsSheet_();
  if (!readSetting_('eventMode', null)) writeSetting_('eventMode', Object.assign({}, DEFAULT_EVENT_MODE, { updatedAt: new Date().toISOString() }));
  if (!readSetting_('content', null)) writeSetting_('content', getContent_());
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

function getSparksSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(SPARKS_SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SPARKS_SHEET_NAME);
  ensureHeaders_(sheet, SPARK_HEADERS);
  return sheet;
}

function getSettingsSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(SETTINGS_SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SETTINGS_SHEET_NAME);
  ensureHeaders_(sheet, SETTINGS_HEADERS);
  return sheet;
}

function getEventsSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(EVENTS_SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(EVENTS_SHEET_NAME);
  ensureHeaders_(sheet, EVENT_HEADERS);
  return sheet;
}

function getEventRegistrationsSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(EVENT_REGISTRATIONS_SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(EVENT_REGISTRATIONS_SHEET_NAME);
  ensureHeaders_(sheet, EVENT_REGISTRATION_HEADERS);
  return sheet;
}

function readSetting_(key, fallback) {
  const sheet = getSettingsSheet_();
  const last = sheet.getLastRow();
  if (last >= 2) {
    const rows = sheet.getRange(2, 1, last - 1, SETTINGS_HEADERS.length).getValues();
    for (let i = rows.length - 1; i >= 0; i--) {
      if (String(rows[i][0]) === key) {
        const raw = rows[i][1];
        if (raw === '' || raw == null) return fallback;
        if (typeof fallback === 'object') {
          try { return JSON.parse(raw); } catch (_) { return fallback; }
        }
        return raw;
      }
    }
  }
  return fallback;
}

function writeSetting_(key, value) {
  const sheet = getSettingsSheet_();
  const serialized = typeof value === 'object' ? JSON.stringify(value) : String(value == null ? '' : value);
  const now = new Date().toISOString();
  const last = sheet.getLastRow();
  if (last >= 2) {
    const rows = sheet.getRange(2, 1, last - 1, SETTINGS_HEADERS.length).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === key) {
        sheet.getRange(i + 2, 1, 1, SETTINGS_HEADERS.length).setValues([[key, serialized, now]]);
        return;
      }
    }
  }
  sheet.appendRow([key, serialized, now]);
}

function getEventMode_() {
  const stored = readSetting_('eventMode', null);
  return Object.assign({}, DEFAULT_EVENT_MODE, stored && typeof stored === 'object' ? stored : {});
}

function getContent_() {
  const stored = readSetting_('content', null);
  const content = {};
  CONTENT_KEYS.forEach(k => { content[k] = stored && typeof stored === 'object' && stored[k] ? String(stored[k]) : ''; });
  return content;
}

function eventsToObjects_(values) {
  const [hdr, ...rows] = values;
  if (!hdr) return [];
  return rows.map(r => {
    const o = {};
    hdr.forEach((h, i) => { o[h] = r[i] == null ? '' : r[i]; });
    return o;
  }).filter(o => o.id);
}

/** The sheet's own header row, so writes never depend on column order. */
function sheetHeaderRow_(sheet) {
  const width = Math.max(sheet.getLastColumn(), 1);
  return sheet.getRange(1, 1, 1, width).getValues()[0].map(h => clean_(h));
}

/** Build a full row for appendRow using the sheet's own header order. */
function sheetRowFor_(sheet, record) {
  return sheetHeaderRow_(sheet).map(h => (h ? safeCell_(record[h] == null ? '' : record[h]) : ''));
}

function findRowByValue_(sheet, headerName, value) {
  const column = sheetHeaderRow_(sheet).indexOf(headerName) + 1;
  if (column < 1) return -1;
  const last = sheet.getLastRow();
  if (last < 2) return -1;
  const cells = sheet.getRange(2, column, last - 1, 1).getValues();
  for (let i = 0; i < cells.length; i++) {
    if (String(cells[i][0]) === String(value)) return i + 2;
  }
  return -1;
}

/** safeCell_ prefixes formula-like values with an apostrophe; undo only that prefix on read. */
function displayCell_(value) {
  const text = value == null ? '' : String(value);
  return text.charAt(0) === "'" && /^[=+\-@]/.test(text.charAt(1)) ? text.slice(1) : text;
}

function displayRegistration_(row) {
  const out = {};
  Object.keys(row).forEach(k => { out[k] = displayCell_(row[k]); });
  return out;
}

function publicEvent_(event) {
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    location: event.location,
    date: event.date,
    imageUrl: event.imageUrl
  };
}

// The admin password lives only in the ADMIN_PASSWORD Script Property. Run
// setAdminPassword('…') once from the Apps Script editor to write it; the
// already-deployed web app picks it up without a redeploy. Nothing secret is
// stored in this file.
function setAdminPassword(password) {
  const value = clean_(password);
  if (value.length < 8) return 'Choose a password of at least 8 characters.';
  props_().setProperty('ADMIN_PASSWORD', value);
  return 'ADMIN_PASSWORD is now set. No redeploy needed.';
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
  if (!cfg.adminPassword) return { ok: false, error: 'Unauthorized' };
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

function eventFields_(body) {
  const mode = getEventMode_();
  const choice = clean_(body.eventParticipationChoice).toLowerCase();
  const enabled = mode.enabled && (choice === 'yes' || choice === 'no');
  if (!enabled) {
    return { eventParticipationEnabled: 'no', eventParticipationChoice: '', eventId: '', eventInterest: '', eventAvailability: '', eventResponseDetails: '' };
  }
  return {
    eventParticipationEnabled: 'yes',
    eventParticipationChoice: choice,
    eventId: clean_(mode.initiativeId || body.eventId).slice(0, 80),
    eventInterest: choice === 'yes' ? clean_(body.eventInterest).slice(0, 160) : '',
    eventAvailability: choice === 'yes' ? clean_(body.eventAvailability).slice(0, 80) : '',
    eventResponseDetails: choice === 'yes' ? clean_(body.eventResponseDetails).slice(0, 1000) : ''
  };
}

function handleSubmit_(body) {
  const v = validate_(body);
  if (!v.ok) return json_({ ok: false, error: 'Validation failed', errors: v.errors });
  const now = new Date().toISOString();
  const app = {
    id: Utilities.getUuid(),
    ...v.data,
    ...eventFields_(body),
    adminNotes: '',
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

/** Pass-it-on sparks: validation, burst limit, bounded sheet pruning, public & admin handlers. */
const MAX_SPARKS_ = 500;
const MAX_PENDING_SPARKS_ = 200;
const SPARK_URL_RE_ = /(https?:\/\/|www\.|[a-z0-9-]+\.(com|org|net|io|edu|gov|co|me|ly|eg)\b)/i;
const SPARK_EMAIL_RE_ = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const SPARK_PHONE_RE_ = /(?:\+?\d[\d\s\-().]{6,}\d)/;
const SPARK_HANDLE_RE_ = /(?:^|\s)@[a-z0-9_.]{2,}/i;
const SPARK_PROFANITY_RE_ = /\b(fuck|shit|bitch|asshole|bastard|slut|whore|cunt|dick|nigger|faggot|retard)\b/i;

function hasDisallowedSparkContent_(text) {
  if (!text) return '';
  if (/[<>]/.test(text)) return 'HTML tags are not allowed.';
  if (SPARK_URL_RE_.test(text) || SPARK_EMAIL_RE_.test(text) || SPARK_PHONE_RE_.test(text) || SPARK_HANDLE_RE_.test(text)) {
    return 'Links, handles, and contact details are not allowed in sparks.';
  }
  if (SPARK_PROFANITY_RE_.test(text)) {
    return 'Please keep your spark kind and free of offensive language.';
  }
  return '';
}

function validateSpark_(body) {
  body = body && typeof body === 'object' ? body : {};
  const errors = {};
  const message = clean_(body.message).replace(/\s+/g, ' ').trim();
  const author = clean_(body.author).replace(/\s+/g, ' ').trim();
  const clientId = clean_(body.clientId).slice(0, 80);

  if (!message || message.length < 3) errors.message = 'Spark message must be at least 3 characters.';
  else if (message.length > 140) errors.message = 'Spark message must be 140 characters or fewer.';
  else {
    const msgIssue = hasDisallowedSparkContent_(message);
    if (msgIssue) errors.message = msgIssue;
  }

  if (author.length > 40) errors.author = 'Display name must be 40 characters or fewer.';
  else if (author) {
    const authorIssue = hasDisallowedSparkContent_(author);
    if (authorIssue) errors.author = authorIssue;
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    data: { message, author, clientId }
  };
}

function checkSparkBurstLimit_() {
  const cache = CacheService.getScriptCache();
  const key = 'spark_post_burst_v1';
  const count = Number(cache.get(key) || '0');
  if (count >= 30) return false;
  cache.put(key, String(count + 1), 600);
  return true;
}

function sparksToObjects_(values) {
  const [hdr, ...rows] = values;
  if (!hdr) return [];
  return rows.map((r, idx) => {
    const o = { _row: idx + 2 };
    hdr.forEach((h, i) => { o[h] = r[i] == null ? '' : String(r[i]); });
    return o;
  }).filter(o => o.id);
}

function pruneSparksBeforeInsert_(sheet) {
  const rows = sparksToObjects_(sheet.getDataRange().getValues());
  const pending = rows.filter(r => r.status === 'pending').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (pending.length >= MAX_PENDING_SPARKS_) {
    const toDelete = pending.slice(0, pending.length - MAX_PENDING_SPARKS_ + 1).map(r => r._row).sort((a, b) => b - a);
    toDelete.forEach(rowNum => sheet.deleteRow(rowNum));
  }
}

function pruneSparksAfterInsert_(sheet) {
  const rows = sparksToObjects_(sheet.getDataRange().getValues());
  if (rows.length <= MAX_SPARKS_) return;
  const rank = { rejected: 0, pending: 1, approved: 2 };
  const sorted = rows.slice().sort((a, b) => {
    const ra = rank[a.status] != null ? rank[a.status] : 1;
    const rb = rank[b.status] != null ? rank[b.status] : 1;
    if (ra !== rb) return ra - rb;
    return a.createdAt.localeCompare(b.createdAt);
  });
  const toDelete = sorted.slice(0, rows.length - MAX_SPARKS_).map(r => r._row).sort((a, b) => b - a);
  toDelete.forEach(rowNum => sheet.deleteRow(rowNum));
}

function handleSparks_(p) {
  const rawLimit = parseInt(clean_(p && p.limit) || '5', 10);
  const limit = Math.min(10, Math.max(1, isNaN(rawLimit) ? 5 : rawLimit));
  const sheet = getSparksSheet_();
  const approved = sparksToObjects_(sheet.getDataRange().getValues())
    .filter(s => s.status === 'approved')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 100);
  for (let i = approved.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = approved[i];
    approved[i] = approved[j];
    approved[j] = tmp;
  }
  const sparks = approved.slice(0, limit).map(s => ({
    id: s.id,
    message: s.message,
    author: s.author,
    createdAt: s.createdAt
  }));
  return json_({ ok: true, sparks });
}

function safeCell_(v) {
  const s = String(v == null ? '' : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function handleSpark_(body) {
  const v = validateSpark_(body);
  if (!v.ok) {
    return json_({ ok: false, error: v.errors.message || v.errors.author || 'Validation failed', errors: v.errors });
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (!checkSparkBurstLimit_()) {
      return json_({ ok: false, error: 'Too many requests. Please try again later.' });
    }
    const sheet = getSparksSheet_();
    pruneSparksBeforeInsert_(sheet);
    const now = new Date().toISOString();
    const id = Utilities.getUuid();
    sheet.appendRow([
      id,
      safeCell_(v.data.message),
      safeCell_(v.data.author),
      'pending',
      safeCell_(v.data.clientId),
      now,
      now
    ]);
    pruneSparksAfterInsert_(sheet);
    return json_({
      ok: true,
      spark: { id, message: v.data.message, author: v.data.author, status: 'pending', createdAt: now }
    });
  } finally {
    lock.releaseLock();
  }
}

function handleAdminSparks_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const filterStatus = clean_(body.status).toLowerCase();
  const sheet = getSparksSheet_();
  let sparks = sparksToObjects_(sheet.getDataRange().getValues())
    .map(s => ({
      id: s.id,
      message: s.message,
      author: s.author,
      status: s.status || 'pending',
      createdAt: s.createdAt,
      updatedAt: s.updatedAt
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (['pending', 'approved', 'rejected'].includes(filterStatus)) {
    sparks = sparks.filter(s => s.status === filterStatus);
  }
  return json_({ ok: true, sparks: sparks.slice(0, 500) });
}

function handleSetSparkStatus_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const id = clean_(body.id);
  const status = clean_(body.status).toLowerCase();
  if (!['approved', 'rejected', 'pending'].includes(status)) {
    return json_({ ok: false, error: 'Invalid status' });
  }
  const sheet = getSparksSheet_();
  const row = findRowIndexById_(sheet, id);
  if (row === -1) return json_({ ok: false, error: 'Not found' });
  const existing = sheet.getRange(row, 1, 1, SPARK_HEADERS.length).getValues()[0];
  const now = new Date().toISOString();
  existing[3] = status;
  existing[6] = now;
  sheet.getRange(row, 1, 1, SPARK_HEADERS.length).setValues([existing]);
  return json_({
    ok: true,
    spark: {
      id: String(existing[0] || ''),
      message: String(existing[1] || ''),
      author: String(existing[2] || ''),
      status,
      createdAt: String(existing[5] || ''),
      updatedAt: now
    }
  });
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

/** Admin: permanently remove one volunteer application. */
function handleDeleteApplication_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const id = clean_(body.id);
  if (!id) return json_({ ok: false, error: 'Not found' });
  const sheet = getSheet_();
  const row = findRowIndexById_(sheet, id);
  if (row === -1) return json_({ ok: false, error: 'Not found' });
  sheet.deleteRow(row);
  return json_({ ok: true, deleted: id });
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

/** Public: event mode, published initiatives and editable public copy. */
function handlePublicConfig_() {
  const mode = getEventMode_();
  const events = eventsToObjects_(getEventsSheet_().getDataRange().getValues())
    .filter(e => String(e.status || '').toLowerCase() === 'published')
    .map(publicEvent_);
  return json_({
    ok: true,
    eventMode: {
      enabled: !!mode.enabled,
      title: clean_(mode.title),
      description: clean_(mode.description),
      intro: clean_(mode.intro),
      initiativeId: clean_(mode.initiativeId),
      updatedAt: mode.updatedAt || ''
    },
    events,
    content: getContent_(),
    contact: { whatsappNumber: cfg_().whatsappNumber }
  });
}

function validateEventInterest_(body) {
  const input = body && typeof body === 'object' ? body : {};
  const data = {
    eventId: clean_(input.eventId).slice(0, 80),
    eventTitle: clean_(input.eventTitle).slice(0, 140),
    name: clean_(input.name).slice(0, 120),
    email: clean_(input.email).toLowerCase().slice(0, 160),
    motivation: clean_(input.motivation).slice(0, 1200),
    hobbies: clean_(input.hobbies).slice(0, 600),
    details: clean_(input.details).slice(0, 800),
    age: clean_(input.age).slice(0, 3),
    city: clean_(input.city).slice(0, 120),
    phone: clean_(input.phone).slice(0, 24),
    availability: clean_(input.availability).slice(0, 80),
    consent: clean_(input.consent)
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

function checkEventInterestBurstLimit_() {
  const cache = CacheService.getScriptCache();
  const key = 'event_interest_burst_v1';
  const count = Number(cache.get(key) || '0');
  return count < 40;
}

/** Count only accepted registrations, so a run of typos never locks the form. */
function consumeEventInterestBurst_() {
  const cache = CacheService.getScriptCache();
  const key = 'event_interest_burst_v1';
  const count = Number(cache.get(key) || '0');
  cache.put(key, String(count + 1), 600);
}

/** Public: expressions of interest for the current event. */
function handleEventInterest_(body) {
  // Silent honeypot.
  if (clean_(body.website)) return json_({ ok: true, registration: null });
  if (!checkEventInterestBurstLimit_()) return json_({ ok: false, error: 'Too many submissions right now. Please try again later.' });
  const v = validateEventInterest_(body);
  if (!v.ok) return json_({ ok: false, error: 'Please review the highlighted fields.', errors: v.errors });
  const now = new Date().toISOString();
  const registration = {
    id: Utilities.getUuid(),
    eventId: v.data.eventId,
    eventTitle: v.data.eventTitle,
    name: v.data.name,
    email: v.data.email,
    motivation: v.data.motivation,
    hobbies: v.data.hobbies,
    details: v.data.details,
    age: v.data.age,
    city: v.data.city,
    phone: v.data.phone,
    availability: v.data.availability,
    consent: v.data.consent,
    status: 'new',
    submittedAt: now,
    updatedAt: now
  };
  const sheet = getEventRegistrationsSheet_();
  sheet.appendRow(sheetRowFor_(sheet, registration));
  consumeEventInterestBurst_();
  const cfg = cfg_();
  const summary = [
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
  return json_({
    ok: true,
    registration,
    notify: {
      whatsappNumber: cfg.whatsappNumber,
      whatsappLink: 'https://wa.me/' + cfg.whatsappNumber + '?text=' + encodeURIComponent(summary),
      adminEmail: cfg.adminEmail
    }
  });
}

/** Admin: all event registers. */
function handleEventRegisters_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const sheet = getEventRegistrationsSheet_();
  const values = sheet.getLastRow() >= 2 ? sheet.getRange(1, 1, sheet.getLastRow(), Math.max(sheet.getLastColumn(), EVENT_REGISTRATION_HEADERS.length)).getValues() : [EVENT_REGISTRATION_HEADERS];
  const registrations = eventsToObjects_(values)
    .map(displayRegistration_)
    .sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')));
  return json_({ ok: true, registrations });
}

/** Admin: move one event register between new / contacted / archived. */
function handleSetEventRegisterStatus_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const id = clean_(body.id);
  const status = clean_(body.status);
  if (!['new', 'contacted', 'archived'].includes(status)) return json_({ ok: false, error: 'Invalid status' });
  const sheet = getEventRegistrationsSheet_();
  const row = findRowByValue_(sheet, 'id', id);
  if (row === -1) return json_({ ok: false, error: 'Registration not found.' });
  const headers = sheetHeaderRow_(sheet);
  const now = new Date().toISOString();
  const statusColumn = headers.indexOf('status') + 1;
  const updatedColumn = headers.indexOf('updatedAt') + 1;
  if (statusColumn > 0) sheet.getRange(row, statusColumn).setValue(status);
  if (updatedColumn > 0) sheet.getRange(row, updatedColumn).setValue(now);
  const values = sheet.getRange(row, 1, 1, headers.length).getValues()[0];
  const registration = {};
  headers.forEach((h, i) => { if (h) registration[h] = values[i] == null ? '' : values[i]; });
  return json_({ ok: true, registration: displayRegistration_(registration) });
}

/** Admin: permanently remove one event registration. */
function handleDeleteEventRegister_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const id = clean_(body.id);
  if (!id) return json_({ ok: false, error: 'Registration not found.' });
  const sheet = getEventRegistrationsSheet_();
  const row = findRowByValue_(sheet, 'id', id);
  if (row === -1) return json_({ ok: false, error: 'Registration not found.' });
  sheet.deleteRow(row);
  return json_({ ok: true, deleted: id });
}

/** Admin: master Event Mode switch plus its public copy. */
function handleSaveEventMode_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const current = getEventMode_();
  const rawEnabled = body.enabled;
  const enabled = rawEnabled === true || String(rawEnabled) === 'true' || String(rawEnabled) === 'yes'
    ? true
    : (rawEnabled === false || String(rawEnabled) === 'false' || String(rawEnabled) === 'no' ? false : !!current.enabled);
  const next = {
    enabled,
    title: body.title != null ? clean_(body.title).slice(0, 140) : current.title,
    description: body.description != null ? clean_(body.description).slice(0, 1200) : current.description,
    intro: body.intro != null ? clean_(body.intro).slice(0, 800) : current.intro,
    initiativeId: body.initiativeId != null ? clean_(body.initiativeId).slice(0, 80) : current.initiativeId,
    updatedAt: new Date().toISOString()
  };
  writeSetting_('eventMode', next);
  return json_({ ok: true, eventMode: next });
}

/** Admin: all initiatives, published and drafts. */
function handleEvents_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const events = eventsToObjects_(getEventsSheet_().getDataRange().getValues())
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return json_({ ok: true, events });
}

function findEventRowIndex_(sheet, id) {
  const last = sheet.getLastRow();
  if (last < 2) return -1;
  const ids = sheet.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) return i + 2;
  }
  return -1;
}

/** Admin: create or update one initiative. */
function handleSaveEvent_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const input = body.event && typeof body.event === 'object' ? body.event : body;
  const title = clean_(input.title).slice(0, 140);
  if (!title) return json_({ ok: false, error: 'Event title is required.' });
  const status = ['published', 'draft', 'archived'].includes(clean_(input.status)) ? clean_(input.status) : 'draft';
  const sheet = getEventsSheet_();
  const now = new Date().toISOString();
  const id = clean_(input.id);
  const row = id ? findEventRowIndex_(sheet, id) : -1;
  if (row !== -1) {
    const existing = sheet.getRange(row, 1, 1, EVENT_HEADERS.length).getValues()[0];
    const created = existing[7] || now;
    const event = {
      id,
      title,
      description: clean_(input.description).slice(0, 1600),
      location: clean_(input.location).slice(0, 160),
      date: clean_(input.date).slice(0, 80),
      status,
      imageUrl: clean_(input.imageUrl).slice(0, 500),
      createdAt: created,
      updatedAt: now
    };
    sheet.getRange(row, 1, 1, EVENT_HEADERS.length).setValues([EVENT_HEADERS.map(h => event[h] == null ? '' : event[h])]);
    return json_({ ok: true, event });
  }
  const event = {
    id: id || Utilities.getUuid(),
    title,
    description: clean_(input.description).slice(0, 1600),
    location: clean_(input.location).slice(0, 160),
    date: clean_(input.date).slice(0, 80),
    status,
    imageUrl: clean_(input.imageUrl).slice(0, 500),
    createdAt: now,
    updatedAt: now
  };
  sheet.appendRow(EVENT_HEADERS.map(h => event[h] == null ? '' : event[h]));
  return json_({ ok: true, event });
}

/** Admin: remove one initiative row. Registrations are never touched. */
function handleDeleteEvent_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const id = clean_(body.id);
  if (!id) return json_({ ok: false, error: 'Event id is required.' });
  const sheet = getEventsSheet_();
  const row = findEventRowIndex_(sheet, id);
  if (row === -1) return json_({ ok: false, error: 'Event not found.' });
  sheet.deleteRow(row);
  return json_({ ok: true, deleted: id });
}

/** Admin: edit safe public copy only. Unknown keys are ignored. */
function handleSaveContent_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const input = body.content && typeof body.content === 'object' ? body.content : body;
  const next = getContent_();
  CONTENT_KEYS.forEach(key => {
    if (Object.prototype.hasOwnProperty.call(input, key)) next[key] = clean_(input[key]).slice(0, key === 'heroLead' || key === 'philosophyLead' || key === 'opportunitiesLead' || key === 'impactLead' || key === 'joinLead' ? 600 : 160);
  });
  writeSetting_('content', next);
  return json_({ ok: true, content: next });
}

/** Admin: private notes on one application. */
function handleSaveNotes_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const id = clean_(body.id);
  const notes = clean_(body.notes).slice(0, 2000);
  const sheet = getSheet_();
  const row = findRowIndexById_(sheet, id);
  if (row === -1) return json_({ ok: false, error: 'Not found' });
  const values = sheet.getRange(row, 1, 1, HEADERS.length).getValues()[0];
  const app = {};
  HEADERS.forEach((h, i) => app[h] = values[i]);
  app.adminNotes = notes;
  app.updatedAt = new Date().toISOString();
  sheet.getRange(row, 1, 1, HEADERS.length).setValues([objectToRow_(app)]);
  return json_({ ok: true, application: { ...app, age: Number(app.age) } });
}

/** Admin: rotate the shared admin password stored in Script Properties. */
function handleChangePassword_(body) {
  const auth = requireAdmin_(body);
  if (!auth.ok) return json_({ ok: false, error: auth.error });
  const next = clean_(body.newPassword);
  if (next.length < 8) return json_({ ok: false, error: 'New password must be at least 8 characters.' });
  props_().setProperty('ADMIN_PASSWORD', next);
  return json_({ ok: true });
}

function doPost(e) {
  try {
    const body = parseBody_(e);
    const action = clean_(body.action || (e.parameter && e.parameter.action));
    if (action === 'submit') return handleSubmit_(body);
    if (action === 'rating') return handleRating_(body);
    if (action === 'ratings') return handleRatings_(body);
    if (action === 'spark') return handleSpark_(body);
    if (action === 'sparks') return handleSparks_(body);
    if (action === 'adminSparks') return handleAdminSparks_(body);
    if (action === 'setSparkStatus') return handleSetSparkStatus_(body);
    if (action === 'setStatus') return handleSetStatus_(body);
    if (action === 'deleteApplication') return handleDeleteApplication_(body);
    if (action === 'resendEmail') return handleResendEmail_(body);
    if (action === 'list') return handleList_(body);
    if (action === 'publicConfig') return handlePublicConfig_();
    if (action === 'eventInterest') return handleEventInterest_(body);
    if (action === 'eventRegisters') return handleEventRegisters_(body);
    if (action === 'setEventRegisterStatus') return handleSetEventRegisterStatus_(body);
    if (action === 'deleteEventRegister') return handleDeleteEventRegister_(body);
    if (action === 'saveEventMode') return handleSaveEventMode_(body);
    if (action === 'events') return handleEvents_(body);
    if (action === 'saveEvent') return handleSaveEvent_(body);
    if (action === 'deleteEvent') return handleDeleteEvent_(body);
    if (action === 'saveContent') return handleSaveContent_(body);
    if (action === 'saveNotes') return handleSaveNotes_(body);
    if (action === 'changePassword') return handleChangePassword_(body);
    return json_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return json_({ ok: false, error: err.message || String(err) });
  }
}

function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    const action = clean_(p.action);
    if (['list', 'ratings', 'adminSparks', 'events', 'config', 'eventRegisters'].includes(action)) {
      return json_({ ok: false, error: 'Use POST for admin actions.' });
    }
    if (action === 'sparks') return handleSparks_(p);
    if (action === 'publicConfig') return handlePublicConfig_();
    if (action === 'ping') return json_({ ok: true, service: 'HEAVEN' });
    return json_({ ok: true, service: 'HEAVEN', message: 'Use POST action=submit or admin actions with password.' });
  } catch (err) {
    return json_({ ok: false, error: err.message || String(err) });
  }
}
