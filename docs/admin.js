(() => {
  'use strict';

  /* ============================================================
     HELPERS
     ============================================================ */
  const $ = (id) => document.getElementById(id);
  const API = window.HEAVEN_API_URL || '';
  const STORAGE_KEY = 'heaven-admin-password';
  const state = {
    apps: [],
    config: {},
    events: [],
    eventRegisters: [],
    eventMode: { enabled: false, title: '', description: '', intro: '', initiativeId: '', updatedAt: '' },
    content: {},
    ratings: [],
    ratingSummary: { count: 0, average: 0, breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } },
    ratingsLoaded: false,
    view: 'overview',
    search: '',
    status: 'all',
    sort: 'newest',
    page: 1,
    perPage: 25,
    communitySearch: '',
    communityRole: 'all',
    communityStatus: 'all',
    registerSearch: '',
    registerStatus: 'all',
    drawerId: null,
    eventModeDirty: false,
    contentDirty: false,
    autoTimer: null,
    lastSync: null
  };

  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  const getPass = () => sessionStorage.getItem(STORAGE_KEY) || '';
  const setPass = (value) => sessionStorage.setItem(STORAGE_KEY, value);
  const clearPass = () => sessionStorage.removeItem(STORAGE_KEY);

  const fmtDate = (value) => {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };
  const fmtDay = (value) => {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  };
  const initials = (name) => {
    const parts = String(name || 'HEAVEN').trim().split(/\s+/).filter(Boolean);
    return esc((parts[0]?.[0] || 'H') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  };
  const normalizePhone = (value) => {
    let digits = String(value || '').replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.startsWith('0')) digits = '20' + digits.slice(1);
    else if (digits.length === 9) digits = '20' + digits;
    return digits;
  };
  const safeUrl = (value) => (/^https?:\/\//i.test(String(value || '').trim()) ? String(value).trim() : '');

  const toast = $('toast');
  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    toast.setAttribute('aria-hidden', 'false');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.classList.remove('show');
      toast.setAttribute('aria-hidden', 'true');
    }, 3400);
  }

  function setConnection(online, label) {
    const text = label || (online ? 'Connected' : 'Disconnected');
    ['connection-status', 'settings-connection', 'login-connection'].forEach((id) => {
      const node = $(id);
      if (!node) return;
      node.classList.toggle('online', !!online);
      node.classList.toggle('offline', !online);
      const span = node.querySelector('span');
      if (span) span.textContent = text;
    });
  }

  /* ============================================================
     API — Apps Script in production, Express locally
     ============================================================ */
  const LOCAL_ROUTES = {
    list: ['/api/admin/applications', 'GET'],
    ratings: ['/api/admin/ratings', 'GET'],
    config: ['/api/admin/config', 'GET'],
    events: ['/api/admin/events', 'GET'],
    eventRegisters: ['/api/admin/event-registers', 'GET'],
    saveEvent: ['/api/admin/events', 'POST'],
    saveEventMode: ['/api/admin/event-mode', 'POST'],
    saveContent: ['/api/admin/content', 'POST'],
    changePassword: ['/api/admin/password', 'POST'],
    publicConfig: ['/api/public-config', 'GET'],
    setStatus: (p) => [`/api/admin/applications/${encodeURIComponent(p.id)}/status`, 'POST'],
    saveNotes: (p) => [`/api/admin/applications/${encodeURIComponent(p.id)}/notes`, 'POST'],
    resendEmail: (p) => [`/api/admin/applications/${encodeURIComponent(p.id)}/resend-email`, 'POST'],
    deleteEvent: (p) => [`/api/admin/events/${encodeURIComponent(p.id)}`, 'DELETE'],
    setEventRegisterStatus: (p) => [`/api/admin/event-registers/${encodeURIComponent(p.id)}/status`, 'POST'],
    deleteEventRegister: (p) => [`/api/admin/event-registers/${encodeURIComponent(p.id)}`, 'DELETE'],
    deleteApplication: (p) => [`/api/admin/applications/${encodeURIComponent(p.id)}`, 'DELETE']
  };

  async function api(action, payload = {}, options = {}) {
    if (API) {
      const res = await fetch(API, {
        method: options.method || 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, password: getPass(), ...payload })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        const err = new Error(data.error || 'Request failed');
        err.status = res.status;
        throw err;
      }
      return data;
    }

    const route = LOCAL_ROUTES[action];
    if (!route) throw new Error(`No local route for action "${action}".`);
    const [path, method] = Array.isArray(route) ? route : route(payload);
    const headers = { 'Content-Type': 'application/json' };
    if (getPass()) headers['x-admin-password'] = getPass();
    const res = await fetch(path, {
      method,
      headers,
      body: method === 'GET' ? undefined : JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || (res.status === 401 ? 'Wrong password.' : 'Request failed'));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /* ============================================================
     APPLICATION HELPERS
     ============================================================ */
  function parseExtra(app) {
    const raw = String(app.more || '');
    const result = {
      message: app.message || '',
      city: app.city || '',
      availability: app.availability || '',
      hearAbout: app.hearAbout || '',
      skills: app.skills || '',
      contactPreference: app.contactPreference || '',
      consent: app.consent || '',
      past: app.past || '',
      talents: app.talents || '',
      idea: app.idea || '',
      business: app.businessIdea || app.business || '',
      eventChoice: app.eventParticipationChoice || '',
      eventInterest: app.eventInterest || '',
      eventAvailability: app.eventAvailability || '',
      eventDetails: app.eventResponseDetails || ''
    };
    const map = {
      'about me': 'message', message: 'message', 'more about them': 'message',
      'city / area': 'city', city: 'city',
      availability: 'availability',
      'heard about us': 'hearAbout',
      skills: 'skills', 'skills / roles': 'skills',
      past: 'past', 'what did you do in the past': 'past',
      talents: 'talents',
      'my idea': 'idea', idea: 'idea',
      'business / project to grow': 'business', 'business idea': 'business',
      'preferred contact': 'contactPreference',
      consent: 'consent',
      'initiative interest': 'eventChoice',
      'initiative contribution': 'eventInterest',
      'initiative availability': 'eventAvailability',
      'initiative note': 'eventDetails'
    };
    const loose = [];
    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      const idx = trimmed.indexOf(':');
      if (idx > 0) {
        const key = trimmed.slice(0, idx).trim().toLowerCase();
        const value = trimmed.slice(idx + 1).trim();
        const target = map[key];
        if (target) {
          if (!result[target]) result[target] = value;
          return;
        }
      }
      loose.push(trimmed);
    });
    if (!result.message) result.message = loose.join('\n') || raw;
    if (Array.isArray(result.skills)) result.skills = result.skills.join(', ');
    if (result.eventChoice) {
      result.eventChoice = /^yes/i.test(result.eventChoice) ? 'yes' : (/^no/i.test(result.eventChoice) ? 'no' : result.eventChoice);
    }
    return result;
  }

  function needsFollowUp(app) {
    if (app.acceptanceEmailError || app.rejectionEmailError) return true;
    if (app.status === 'accepted' && !app.acceptanceEmailSentAt) return true;
    if (app.status === 'rejected' && !app.rejectionEmailSentAt) return true;
    if (app.status === 'pending' && app.submittedAt && Date.now() - new Date(app.submittedAt).getTime() > 2 * 86400000) return true;
    return false;
  }

  function counts() {
    const list = state.apps;
    return {
      all: list.length,
      pending: list.filter((a) => a.status === 'pending').length,
      accepted: list.filter((a) => a.status === 'accepted').length,
      rejected: list.filter((a) => a.status === 'rejected').length,
      followup: list.filter(needsFollowUp).length,
      initiative: list.filter((a) => (a.eventParticipationChoice || parseExtra(a).eventChoice) === 'yes').length,
      cities: new Set(list.map((a) => String(a.city || parseExtra(a).city || '').trim().toLowerCase()).filter(Boolean)).size
    };
  }

  function formatDetails(app) {
    const x = parseExtra(app);
    return [
      'HEAVEN Volunteer Application',
      `Name: ${app.name || '—'}`,
      `Phone: ${app.number || '—'}`,
      `Age: ${app.age || '—'}`,
      `Email: ${app.email || '—'}`,
      `City / area: ${x.city || '—'}`,
      `Availability: ${x.availability || '—'}`,
      `Preferred contact: ${x.contactPreference || '—'}`,
      `Roles: ${x.skills || '—'}`,
      `Heard about us: ${x.hearAbout || '—'}`,
      `Experience: ${app.experience === 'yes' ? 'Yes' : 'No'}`,
      `Experience details: ${app.experience === 'yes' ? (app.experienceDetails || '—') : '—'}`,
      `Past: ${x.past || '—'}`,
      `Talents: ${x.talents || '—'}`,
      `Idea: ${x.idea || '—'}`,
      `Business / project: ${x.business || '—'}`,
      `About them: ${x.message || '—'}`,
      `Initiative interest: ${x.eventChoice === 'yes' ? 'Yes' : (x.eventChoice === 'no' ? 'No' : '—')}`,
      `Initiative contribution: ${x.eventInterest || '—'}`,
      `Initiative availability: ${x.eventAvailability || '—'}`,
      `Initiative note: ${x.eventDetails || '—'}`,
      `Admin notes: ${app.adminNotes || '—'}`,
      `Submitted: ${fmtDate(app.submittedAt)}`,
      `Status: ${app.status || 'pending'}`,
      `ID: ${app.id || '—'}`
    ].join('\n');
  }

  function adminWaLink(app) {
    if (app.whatsappLink) return app.whatsappLink;
    const number = String(state.config.whatsappNumber || '201223572301').replace(/\D/g, '');
    return `https://wa.me/${number}?text=${encodeURIComponent(formatDetails(app) + '\n\nPlease review this volunteer in the HEAVEN admin dashboard.')}`;
  }

  function volunteerRequestLink(app) {
    const number = normalizePhone(app.number);
    const text = [
      `Hi ${app.name || 'there'}, this is the HEAVEN team.`,
      'Thank you for applying to volunteer with us 💙',
      'Could you confirm a few details so we can find the best place for you?',
      '1) Your city / area',
      '2) When you can usually help',
      '3) The kind of help you prefer',
      '4) Anything you would like us to know',
      'You can simply reply here. Thank you!'
    ].join('\n');
    return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return;
      }
    } catch (_) {}
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); } catch (_) {}
    area.remove();
  }

  /* ============================================================
     NAVIGATION
     ============================================================ */
  const VIEW_META = {
    overview: ['Workspace', 'Overview'],
    registrations: ['People', 'Registrations'],
    'event-mode': ['Backend', 'Event Mode'],
    events: ['Public story', 'Events & Initiatives'],
    'event-registers': ['Public interest', 'Event Registers'],
    community: ['People', 'Community Management'],
    content: ['Public voice', 'Website Content'],
    ratings: ['Anonymous', 'Visitor Ratings'],
    settings: ['System', 'Settings'],
    account: ['Private', 'Admin Account']
  };

  function setView(view, options = {}) {
    if (!VIEW_META[view]) view = 'overview';
    state.view = view;
    document.querySelectorAll('[data-view-panel]').forEach((panel) => {
      const on = panel.dataset.viewPanel === view;
      panel.hidden = !on;
      panel.classList.toggle('is-active', on);
    });
    document.querySelectorAll('.side-item[data-view]').forEach((button) => {
      const on = button.dataset.view === view;
      button.classList.toggle('is-active', on);
      if (on) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    const meta = VIEW_META[view];
    const kicker = $('topbar-kicker');
    const title = $('topbar-title');
    if (kicker) kicker.textContent = meta[0];
    if (title) title.textContent = meta[1];
    document.title = `HEAVEN Admin — ${meta[1]}`;
    closeNav();
    if (view === 'registrations') renderRegistrations();
    if (view === 'community') renderCommunity();
    if (view === 'event-mode') renderEventMode();
    if (view === 'events') renderEvents();
    if (view === 'event-registers') renderEventRegisters();
    if (view === 'content') renderContent();
    if (view === 'ratings') renderRatings();
    if (view === 'settings') renderSettings();
    if (view === 'account') renderAccount();
    if (options.scroll !== false) {
      const main = $('admin-content');
      if (main) main.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  document.querySelectorAll('.side-item[data-view]').forEach((button) => {
    button.addEventListener('click', () => setView(button.dataset.view));
  });
  document.addEventListener('click', (event) => {
    const go = event.target.closest('[data-goto]');
    if (!go) return;
    setView(go.dataset.goto);
  });

  /* mobile sidebar */
  const shell = $('dashboard');
  const navOpen = $('sidebar-open');
  const navClose = $('sidebar-close');
  const navScrim = $('sidebar-scrim');
  function openNav() {
    if (!shell) return;
    shell.classList.add('nav-open');
    if (navOpen) navOpen.setAttribute('aria-expanded', 'true');
  }
  function closeNav() {
    if (!shell) return;
    shell.classList.remove('nav-open');
    if (navOpen) navOpen.setAttribute('aria-expanded', 'false');
  }
  navOpen?.addEventListener('click', openNav);
  navClose?.addEventListener('click', closeNav);
  navScrim?.addEventListener('click', closeNav);
  window.addEventListener('resize', () => { if (window.innerWidth > 1040) closeNav(); });

  /* ============================================================
     RENDER — OVERVIEW
     ============================================================ */
  function renderOverview() {
    const c = counts();
    const stats = $('overview-stats');
    if (stats) {
      stats.innerHTML = [
        ['Total registrations', c.all, 'Everyone who reached out', ''],
        ['Pending review', c.pending, 'Waiting for a human reply', 'is-pending'],
        ['Accepted', c.accepted, 'Part of the volunteer family', 'is-accepted'],
        ['Initiative interest', c.initiative, 'Said yes to the current initiative', ''],
        ['Average rating', state.ratingSummary.count ? Number(state.ratingSummary.average).toFixed(1) : '—', `${state.ratingSummary.count} visitor rating${state.ratingSummary.count === 1 ? '' : 's'}`, '']
      ].map(([label, value, note, cls]) => `
        <article class="kpi ${cls}">
          <span class="kpi-label">${esc(label)}</span>
          <strong>${esc(value)}</strong>
          <small>${esc(note)}</small>
        </article>`).join('');
    }
    if ($('side-registrations')) $('side-registrations').textContent = String(c.all);
    if ($('side-ratings')) $('side-ratings').textContent = String(state.ratingSummary.count);
    if ($('side-event-registers')) $('side-event-registers').textContent = String(state.eventRegisters.length);
    if ($('overview-stamp')) {
      $('overview-stamp').textContent = state.lastSync ? `Synced ${fmtDate(state.lastSync)}` : 'Not synced yet';
    }
    if ($('sidebar-sync')) {
      $('sidebar-sync').textContent = state.lastSync ? `Last sync ${fmtDate(state.lastSync)}` : 'Waiting for first sync…';
    }

    renderTrend();
    renderOverviewMode();
    renderOverviewRecent();
    renderOverviewEvents();
    renderOverviewRatings();
  }

  function renderTrend() {
    const chart = $('trend-chart');
    if (!chart) return;
    const days = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      days.push({ date: d, count: 0 });
    }
    state.apps.forEach((app) => {
      if (!app.submittedAt) return;
      const d = new Date(app.submittedAt);
      if (Number.isNaN(d.getTime())) return;
      d.setHours(0, 0, 0, 0);
      const bucket = days.find((entry) => entry.date.getTime() === d.getTime());
      if (bucket) bucket.count += 1;
    });
    const max = Math.max(1, ...days.map((d) => d.count));
    chart.classList.toggle('is-empty', days.every((d) => d.count === 0));
    if (days.every((d) => d.count === 0)) {
      chart.textContent = 'No registrations in the last 14 days.';
      return;
    }
    chart.innerHTML = days.map((d) => `
      <div class="trend-bar" title="${esc(d.date.toDateString())}: ${d.count} registration${d.count === 1 ? '' : 's'}">
        <b>${d.count || ''}</b>
        <i style="height:${Math.max(3, Math.round((d.count / max) * 110))}px"></i>
        <span>${esc(d.date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }))}</span>
      </div>`).join('');
  }

  function renderOverviewMode() {
    const node = $('overview-event-mode');
    const copy = $('overview-event-copy');
    if (!node) return;
    const on = !!state.eventMode.enabled;
    node.innerHTML = `<span class="mode-badge ${on ? 'is-on' : 'is-off'}">${on ? 'Event participation is on' : 'Event participation is off'}</span>`;
    if (copy) {
      copy.textContent = on
        ? (state.eventMode.title || 'The initiative section is visible at the end of the application.')
        : 'Visitors are not asked about the initiative. Existing responses remain stored.';
    }
    const dot = $('side-event-mode');
    if (dot) dot.classList.toggle('is-on', on);
  }

  function renderOverviewRecent() {
    const list = $('overview-recent');
    if (!list) return;
    const recent = [...state.apps]
      .sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0))
      .slice(0, 5);
    if (!recent.length) {
      list.innerHTML = '<p class="mini-empty">No registrations yet. New applications will appear here.</p>';
      return;
    }
    list.innerHTML = recent.map((app) => {
      const x = parseExtra(app);
      return `<button type="button" class="mini-row" data-open-app="${esc(app.id)}">
        <span class="mini-avatar" aria-hidden="true">${initials(app.name)}</span>
        <div><strong>${esc(app.name || 'Unnamed volunteer')}</strong><small>${esc(x.city || app.email || 'No city provided')} · ${esc(x.skills || 'No role chosen')}</small></div>
        <time datetime="${esc(app.submittedAt || '')}">${esc(fmtDay(app.submittedAt))}</time>
      </button>`;
    }).join('');
  }

  function renderOverviewEvents() {
    const list = $('overview-events');
    if (!list) return;
    const events = [...state.events]
      .filter((event) => event.status !== 'archived')
      .sort((a, b) => {
        if ((a.status === 'published') !== (b.status === 'published')) return a.status === 'published' ? -1 : 1;
        return String(a.date || '').localeCompare(String(b.date || ''));
      })
      .slice(0, 4);
    if (!events.length) {
      list.innerHTML = '<p class="mini-empty">No events yet. Publish one to show it on the public site.</p>';
      return;
    }
    list.innerHTML = events.map((event) => `
      <div class="mini-row">
        <span class="mini-avatar" aria-hidden="true">◇</span>
        <div><strong>${esc(event.title)}</strong><small>${esc(event.date || 'No date')}${event.location ? ` · ${esc(event.location)}` : ''}</small></div>
        <span class="event-status ${esc(event.status)}">${esc(event.status)}</span>
      </div>`).join('');
  }

  function renderOverviewRatings() {
    const node = $('overview-ratings');
    if (!node) return;
    const count = state.ratingSummary.count || 0;
    const average = count ? Number(state.ratingSummary.average).toFixed(1) : '—';
    const filled = count ? Math.round(Number(state.ratingSummary.average)) : 0;
    const stars = '★★★★★'.slice(0, filled) + '☆☆☆☆☆'.slice(0, 5 - filled);
    node.innerHTML = `<strong>${esc(average)}</strong><div><span class="mini-stars" aria-hidden="true">${stars}</span><small>${count ? `${count} anonymous rating${count === 1 ? '' : 's'}` : 'No ratings loaded yet'}</small></div>`;
  }

  /* ============================================================
     RENDER — REGISTRATIONS
     ============================================================ */
  function parseRoles(value) {
    return String(value || '').split(',').map((s) => s.trim()).filter(Boolean);
  }

  function filteredApps() {
    const q = state.search.trim().toLowerCase();
    const view = state.status;
    let list = state.apps.filter((app) => {
      const x = parseExtra(app);
      if (view === 'pending' || view === 'accepted' || view === 'rejected') {
        if ((app.status || 'pending') !== view) return false;
      } else if (view === 'followup' && !needsFollowUp(app)) return false;
      else if (view === 'initiative' && x.eventChoice !== 'yes') return false;
      if (!q) return true;
      return [
        app.name, app.email, app.number, app.age, app.experienceDetails,
        x.city, x.availability, x.skills, x.talents, x.idea, x.business,
        x.contactPreference, x.message, x.eventDetails, app.adminNotes
      ].join(' ').toLowerCase().includes(q);
    });
    list = [...list].sort((a, b) => {
      if (state.sort === 'oldest') return new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0);
      if (state.sort === 'name') return String(a.name || '').localeCompare(String(b.name || ''));
      if (state.sort === 'status') return String(a.status || 'pending').localeCompare(String(b.status || 'pending'));
      return new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0);
    });
    return list;
  }

  function appCard(app) {
    const x = parseExtra(app);
    const status = app.status || 'pending';
    const roles = parseRoles(x.skills);
    return `<article class="reg-card" data-open-app="${esc(app.id)}" tabindex="0" role="button" aria-label="Open registration for ${esc(app.name || 'volunteer')}">
      <div class="reg-person">
        <span class="reg-avatar" aria-hidden="true">${initials(app.name)}</span>
        <div><strong>${esc(app.name || 'Unnamed volunteer')}</strong><small>${esc(app.email || 'No email')}</small></div>
      </div>
      <div class="reg-cell">
        <span>${esc(app.number || 'No phone')}</span>
        <small>${esc(x.city || 'No city')} · ${esc(x.contactPreference || 'No preference')}</small>
      </div>
      <div class="reg-cell">
        <div class="reg-chips">
          ${roles.slice(0, 2).map((role) => `<span class="reg-chip">${esc(role)}</span>`).join('') || '<span class="reg-chip">No role</span>'}
          ${roles.length > 2 ? `<span class="reg-chip">+${roles.length - 2}</span>` : ''}
          ${x.availability ? `<span class="reg-chip is-strong">${esc(x.availability)}</span>` : ''}
          ${x.eventChoice === 'yes' ? '<span class="reg-chip is-initiative">Initiative</span>' : ''}
          ${needsFollowUp(app) ? '<span class="reg-chip is-strong">Follow-up</span>' : ''}
        </div>
      </div>
      <div class="reg-status"><span class="status status-${esc(status)}">${esc(status)}</span></div>
      <div class="reg-actions">
        <button type="button" class="reg-open" data-open-app="${esc(app.id)}" aria-label="View details for ${esc(app.name || 'volunteer')}">→</button>
        <button type="button" class="admin-btn admin-btn-danger admin-btn-mini" data-delete-application="${esc(app.id)}" aria-label="Delete application for ${esc(app.name || 'volunteer')}">Delete</button>
      </div>
    </article>`;
  }

  function renderRegistrations() {
    const listNode = $('registrations-list');
    const empty = $('registrations-empty');
    const status = $('registrations-status');
    if (!listNode) return;
    const list = filteredApps();
    const totalPages = Math.max(1, Math.ceil(list.length / state.perPage));
    state.page = Math.min(Math.max(1, state.page), totalPages);
    const start = (state.page - 1) * state.perPage;
    const pageList = list.slice(start, start + state.perPage);

    if (status) status.textContent = state.apps.length
      ? `${list.length} of ${state.apps.length} registration${state.apps.length === 1 ? '' : 's'} in this view.`
      : 'No registrations loaded yet.';
    listNode.innerHTML = pageList.map(appCard).join('');
    if (empty) empty.hidden = list.length !== 0;
    if ($('registrations-count')) {
      $('registrations-count').textContent = `${state.apps.length} application${state.apps.length === 1 ? '' : 's'}`;
    }
    if ($('pagination-label')) $('pagination-label').textContent = `Page ${state.page} of ${totalPages}`;
    if ($('pagination-prev')) $('pagination-prev').disabled = state.page <= 1;
    if ($('pagination-next')) $('pagination-next').disabled = state.page >= totalPages;
  }

  /* ============================================================
     RENDER — EVENT MODE
     ============================================================ */
  function renderEventMode(force = false) {
    const mode = state.eventMode;
    if ($('event-mode-state')) {
      $('event-mode-state').textContent = mode.enabled ? 'On' : 'Off';
      $('event-mode-state').className = `mode-badge ${mode.enabled ? 'is-on' : 'is-off'}`;
    }
    const toggle = $('event-mode-toggle');
    if (toggle && (force || !state.eventModeDirty)) toggle.checked = !!mode.enabled;
    if ($('event-mode-toggle-label')) {
      $('event-mode-toggle-label').textContent = (toggle ? toggle.checked : mode.enabled)
        ? 'Event participation on'
        : 'Event participation off';
    }
    if (force || !state.eventModeDirty) {
      if ($('event-mode-title')) $('event-mode-title').value = mode.title || '';
      if ($('event-mode-description')) $('event-mode-description').value = mode.description || '';
      if ($('event-mode-intro')) $('event-mode-intro').value = mode.intro || '';
    }
    const select = $('event-mode-initiative');
    if (select) {
      const current = mode.initiativeId || '';
      const options = ['<option value="">No linked event</option>'];
      state.events.forEach((event) => {
        options.push(`<option value="${esc(event.id)}"${event.id === current ? ' selected' : ''}>${esc(event.title)} (${esc(event.status)})</option>`);
      });
      if (current && !state.events.some((event) => event.id === current)) {
        options.push(`<option value="${esc(current)}" selected>Linked event (not in the list)</option>`);
      }
      select.innerHTML = options.join('');
    }
    if ($('event-mode-updated')) {
      $('event-mode-updated').textContent = mode.updatedAt ? `Updated ${fmtDate(mode.updatedAt)}` : 'Not saved yet';
    }
    renderInterested();
  }

  function renderInterested() {
    const listNode = $('interested-list');
    const empty = $('interested-empty');
    if (!listNode) return;
    const interested = state.apps.filter((app) => parseExtra(app).eventChoice === 'yes');
    if ($('interested-count')) $('interested-count').textContent = `${interested.length}`;
    listNode.innerHTML = interested
      .sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0))
      .map((app) => {
        const x = parseExtra(app);
        return `<div class="interested-row">
          <div><strong>${esc(app.name || 'Unnamed volunteer')}</strong><small>${esc(app.email || 'No email')} · ${esc(app.number || 'No phone')}</small></div>
          <div><small>${esc(x.eventInterest || 'No contribution chosen')} · ${esc(x.eventAvailability || 'Availability not given')}</small>${x.eventDetails ? `<p>${esc(x.eventDetails)}</p>` : ''}</div>
          <div class="row-actions">
            <button type="button" class="admin-btn admin-btn-quiet admin-btn-mini" data-open-app="${esc(app.id)}">Open</button>
            <button type="button" class="admin-btn admin-btn-danger admin-btn-mini" data-delete-application="${esc(app.id)}" aria-label="Delete application for ${esc(app.name || 'volunteer')}">Delete</button>
          </div>
        </div>`;
      }).join('');
    if (empty) empty.hidden = interested.length !== 0;
  }

  /* ============================================================
     RENDER — EVENTS
     ============================================================ */
  function renderEvents() {
    const listNode = $('events-list');
    const empty = $('events-empty');
    if (!listNode) return;
    const events = [...state.events].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    listNode.innerHTML = events.map((event) => `
      <article class="event-admin-card">
        <div class="event-admin-top">
          <h3>${esc(event.title)}</h3>
          <span class="event-status ${esc(event.status)}">${esc(event.status)}</span>
        </div>
        <p class="event-meta">${esc(event.date || 'No date')}${event.location ? ` · ${esc(event.location)}` : ''}</p>
        ${event.description ? `<p>${esc(event.description)}</p>` : '<p>No description yet.</p>'}
        <div class="event-admin-actions">
          <button type="button" class="admin-btn admin-btn-quiet admin-btn-mini" data-edit-event="${esc(event.id)}">Edit</button>
          <button type="button" class="admin-btn ${event.status === 'published' ? 'admin-btn-quiet' : 'admin-btn-ok'} admin-btn-mini" data-toggle-event="${esc(event.id)}">${event.status === 'published' ? 'Unpublish' : 'Publish'}</button>
          <button type="button" class="admin-btn admin-btn-danger admin-btn-mini" data-delete-event="${esc(event.id)}">Delete</button>
        </div>
      </article>`).join('');
    if (empty) empty.hidden = events.length !== 0;
  }

  function renderEventRegisters() {
    const listNode = $('register-list');
    const empty = $('register-empty');
    if (!listNode) return;
    const query = state.registerSearch.trim().toLowerCase();
    const rows = state.eventRegisters
      .filter((row) => state.registerStatus === 'all' || (row.status || 'new') === state.registerStatus)
      .filter((row) => {
        if (!query) return true;
        return [
          row.name, row.email, row.eventTitle, row.eventId, row.motivation,
          row.hobbies, row.details, row.city, row.phone
        ].join(' ').toLowerCase().includes(query);
      })
      .sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')));

    if ($('event-registers-count')) {
      $('event-registers-count').textContent = `${state.eventRegisters.length} register${state.eventRegisters.length === 1 ? '' : 's'}`;
    }

    listNode.innerHTML = rows.map((row) => {
      const status = row.status || 'new';
      const meta = [row.eventTitle || row.eventId || 'Current event', row.availability, row.age ? `Age ${row.age}` : '', row.city]
        .filter(Boolean).map(esc).join(' · ');
      const email = String(row.email || '');
      return `<article class="register-card" data-register="${esc(row.id)}">
        <div class="register-top">
          <div>
            <h3>${esc(row.name || 'Unnamed')}</h3>
            <p class="register-meta">${meta}</p>
          </div>
          <span class="event-status register-status ${esc(status)}">${esc(status)}</span>
        </div>
        <p class="register-motivation">“${esc(row.motivation || 'No note shared.')}”</p>
        ${row.hobbies ? `<p class="register-line"><strong>Hobbies</strong> ${esc(row.hobbies)}</p>` : ''}
        ${row.details ? `<p class="register-line"><strong>More</strong> ${esc(row.details)}</p>` : ''}
        <p class="register-contact">${esc(email || 'No email')}${row.phone ? ` · ${esc(row.phone)}` : ''} <span>· ${esc(fmtDate(row.submittedAt))}</span></p>
        <div class="register-actions">
          <a class="admin-btn admin-btn-primary admin-btn-mini" href="mailto:${encodeURIComponent(email || '')}?subject=${encodeURIComponent('HEAVEN event — ' + (row.eventTitle || 'your interest'))}">Reply by email</a>
          <button type="button" class="admin-btn admin-btn-ok admin-btn-mini" data-register-status="contacted" ${status === 'contacted' ? 'disabled' : ''}>Mark contacted</button>
          <button type="button" class="admin-btn admin-btn-quiet admin-btn-mini" data-register-status="new" ${status === 'new' ? 'disabled' : ''}>Mark new</button>
          <button type="button" class="admin-btn admin-btn-danger admin-btn-mini" data-register-status="archived" ${status === 'archived' ? 'disabled' : ''}>Archive</button>
          <button type="button" class="admin-btn admin-btn-danger admin-btn-mini" data-delete-register="${esc(row.id)}" aria-label="Delete registration for ${esc(row.name || 'participant')}">Delete</button>
        </div>
      </article>`;
    }).join('');

    if (empty) empty.hidden = rows.length !== 0;
    if (!rows.length && state.eventRegisters.length && empty) {
      empty.querySelector('h3').textContent = 'No registers match this view.';
      empty.querySelector('p').textContent = 'Clear the search or choose another status.';
    } else if (empty) {
      empty.querySelector('h3').textContent = 'No event registers yet.';
      empty.querySelector('p').textContent = 'When someone uses “Express your interest”, their note appears here with the event they chose.';
    }
  }

  function resetEventForm() {
    if ($('event-form')) $('event-form').hidden = true;
    if ($('event-id')) $('event-id').value = '';
    if ($('event-title')) $('event-title').value = '';
    if ($('event-description')) $('event-description').value = '';
    if ($('event-location')) $('event-location').value = '';
    if ($('event-date')) $('event-date').value = '';
    if ($('event-image')) $('event-image').value = '';
    if ($('event-status')) $('event-status').value = 'draft';
    if ($('event-error')) $('event-error').textContent = '';
    if ($('event-form-heading')) $('event-form-heading').textContent = 'New initiative';
  }

  function openEventForm(event) {
    const form = $('event-form');
    if (!form) return;
    resetEventForm();
    form.hidden = false;
    if (event) {
      if ($('event-form-heading')) $('event-form-heading').textContent = 'Edit initiative';
      if ($('event-id')) $('event-id').value = event.id || '';
      if ($('event-title')) $('event-title').value = event.title || '';
      if ($('event-description')) $('event-description').value = event.description || '';
      if ($('event-location')) $('event-location').value = event.location || '';
      if ($('event-date')) $('event-date').value = event.date || '';
      if ($('event-image')) $('event-image').value = event.imageUrl || '';
      if ($('event-status')) $('event-status').value = event.status || 'draft';
    }
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('event-title')?.focus({ preventScroll: true });
  }

  $('event-new')?.addEventListener('click', () => openEventForm(null));
  $('event-new-empty')?.addEventListener('click', () => openEventForm(null));
  $('event-cancel')?.addEventListener('click', resetEventForm);

  $('event-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const title = $('event-title')?.value.trim() || '';
    const errorNode = $('event-error');
    if (errorNode) errorNode.textContent = '';
    if (!title) {
      if (errorNode) errorNode.textContent = 'Please give the initiative a title.';
      $('event-title')?.focus();
      return;
    }
    const payload = {
      id: $('event-id')?.value || '',
      title,
      description: $('event-description')?.value.trim() || '',
      location: $('event-location')?.value.trim() || '',
      date: $('event-date')?.value.trim() || '',
      status: $('event-status')?.value || 'draft',
      imageUrl: $('event-image')?.value.trim() || ''
    };
    const button = $('event-save');
    if (button) { button.disabled = true; button.textContent = 'Saving…'; }
    try {
      const data = await api('saveEvent', { event: payload });
      const saved = data.event || payload;
      const idx = state.events.findIndex((item) => item.id === saved.id);
      if (idx === -1) state.events.push(saved);
      else state.events[idx] = saved;
      resetEventForm();
      renderEvents();
      renderEventMode();
      renderOverviewEvents();
      showToast(payload.id ? 'Initiative updated.' : 'Initiative created.');
    } catch (err) {
      if (errorNode) errorNode.textContent = err.message || 'Could not save the initiative.';
      showToast(err.message || 'Could not save the initiative.');
    } finally {
      if (button) { button.disabled = false; button.textContent = 'Save initiative'; }
    }
  });

  document.addEventListener('click', async (event) => {
    const edit = event.target.closest('[data-edit-event]');
    if (edit) {
      const found = state.events.find((item) => item.id === edit.dataset.editEvent);
      if (found) openEventForm(found);
      return;
    }

    const toggle = event.target.closest('[data-toggle-event]');
    if (toggle) {
      const found = state.events.find((item) => item.id === toggle.dataset.toggleEvent);
      if (!found) return;
      const status = found.status === 'published' ? 'draft' : 'published';
      toggle.disabled = true;
      try {
        const data = await api('saveEvent', { event: { ...found, status } });
        const idx = state.events.findIndex((item) => item.id === found.id);
        if (idx !== -1) state.events[idx] = data.event || { ...found, status };
        renderEvents();
        renderEventMode();
        renderOverviewEvents();
        showToast(status === 'published' ? 'Initiative published.' : 'Initiative moved to draft.');
      } catch (err) {
        showToast(err.message || 'Could not update the initiative.');
      } finally {
        toggle.disabled = false;
      }
      return;
    }

    const del = event.target.closest('[data-delete-event]');
    if (del) {
      const found = state.events.find((item) => item.id === del.dataset.deleteEvent);
      if (!found) return;
      const ok = await confirmAction({
        title: 'Delete this initiative?',
        copy: `“${found.title}” will be removed from the site and the events list. Registrations and initiative responses are never deleted.`,
        okLabel: 'Delete initiative'
      });
      if (!ok) return;
      del.disabled = true;
      try {
        await api('deleteEvent', { id: found.id });
        state.events = state.events.filter((item) => item.id !== found.id);
        renderEvents();
        renderEventMode();
        renderOverviewEvents();
        showToast('Initiative deleted. Registrations were not touched.');
      } catch (err) {
        showToast(err.message || 'Could not delete the initiative.');
      } finally {
        del.disabled = false;
      }
    }
  });

  /* ============================================================
     EVENT REGISTERS — filters, status and export
     ============================================================ */
  $('register-search')?.addEventListener('input', () => {
    state.registerSearch = $('register-search').value || '';
    renderEventRegisters();
  });
  $('register-status-filter')?.addEventListener('change', () => {
    state.registerStatus = $('register-status-filter').value || 'all';
    renderEventRegisters();
  });
  $('register-refresh')?.addEventListener('click', async () => {
    const button = $('register-refresh');
    if (button) button.disabled = true;
    try {
      await loadEventRegisters(false);
      renderEventRegisters();
      showToast('Event registers refreshed.');
    } finally {
      if (button) button.disabled = false;
    }
  });
  $('register-export')?.addEventListener('click', () => {
    if (!state.eventRegisters.length) { showToast('No event registers to export yet.'); return; }
    const rows = [['Name', 'Email', 'Phone', 'Age', 'City', 'Availability', 'Event', 'Why', 'Hobbies', 'More', 'Status', 'Submitted', 'ID']];
    state.eventRegisters.forEach((row) => rows.push([
      row.name, row.email, row.phone, row.age, row.city, row.availability,
      row.eventTitle || row.eventId, row.motivation, row.hobbies, row.details,
      row.status, row.submittedAt, row.id
    ]));
    downloadCsv(rows, `heaven-event-registers-${new Date().toISOString().slice(0, 10)}.csv`);
    showToast(`${state.eventRegisters.length} register${state.eventRegisters.length === 1 ? '' : 's'} exported.`);
  });

  document.addEventListener('click', async (event) => {
    const deleteRegister = event.target.closest('[data-delete-register]');
    if (deleteRegister) {
      const regCard = deleteRegister.closest('[data-register]');
      const regId = regCard?.dataset.register;
      const found = state.eventRegisters.find((row) => row.id === regId);
      if (!found) return;
      const ok = await confirmAction({
        title: 'Delete this registration?',
        copy: `${found.name || 'This participant'}'s interest${found.eventTitle ? ` in “${found.eventTitle}”` : ''} will be permanently removed. This cannot be undone.`,
        okLabel: 'Delete registration'
      });
      if (!ok) return;
      deleteRegister.disabled = true;
      try {
        await api('deleteEventRegister', { id: regId });
        state.eventRegisters = state.eventRegisters.filter((row) => row.id !== regId);
        renderEventRegisters();
        showToast('Registration deleted.');
      } catch (err) {
        showToast(err.message || 'Could not delete the registration.');
      } finally {
        deleteRegister.disabled = false;
      }
      return;
    }
    const action = event.target.closest('[data-register-status]');
    if (!action) return;
    const card = action.closest('[data-register]');
    const id = card?.dataset.register;
    const found = state.eventRegisters.find((row) => row.id === id);
    if (!found) return;
    const status = action.dataset.registerStatus;
    const previous = found.status || 'new';
    action.disabled = true;
    try {
      const data = await api('setEventRegisterStatus', { id, status });
      const saved = data.registration || { ...found, status };
      const idx = state.eventRegisters.findIndex((row) => row.id === id);
      if (idx !== -1) state.eventRegisters[idx] = saved;
      renderEventRegisters();
      showToast(`Register marked ${status}.`);
    } catch (err) {
      found.status = previous;
      action.disabled = false;
      showToast(err.message || 'Could not update the register.');
    }
  });

  /* ============================================================
     RENDER — COMMUNITY
     ============================================================ */
  function renderCommunity() {
    const listNode = $('community-list');
    const empty = $('community-empty');
    if (!listNode) return;
    const c = counts();
    if ($('community-stats')) {
      $('community-stats').innerHTML = [
        ['Accepted volunteers', c.accepted],
        ['Waiting applicants', c.pending],
        ['Initiative interest', c.initiative],
        ['Cities represented', c.cities]
      ].map(([label, value]) => `<article class="kpi"><span class="kpi-label">${esc(label)}</span><strong>${esc(value)}</strong></article>`).join('');
    }
    if ($('community-count')) $('community-count').textContent = `${c.all} volunteer${c.all === 1 ? '' : 's'}`;

    const roles = new Set();
    state.apps.forEach((app) => parseRoles(parseExtra(app).skills).forEach((role) => roles.add(role)));
    const roleSelect = $('community-role');
    if (roleSelect) {
      const current = state.communityRole;
      roleSelect.innerHTML = '<option value="all">All roles</option>' +
        [...roles].sort().map((role) => `<option value="${esc(role)}"${role === current ? ' selected' : ''}>${esc(role)}</option>`).join('');
    }

    const q = state.communitySearch.trim().toLowerCase();
    const list = state.apps.filter((app) => {
      const x = parseExtra(app);
      if (state.communityStatus !== 'all' && (app.status || 'pending') !== state.communityStatus) return false;
      if (state.communityRole !== 'all' && !parseRoles(x.skills).includes(state.communityRole)) return false;
      if (!q) return true;
      return [app.name, app.email, app.number, x.city, x.skills, x.idea, x.talents].join(' ').toLowerCase().includes(q);
    });

    listNode.innerHTML = list.map((app) => {
      const x = parseExtra(app);
      const roles = parseRoles(x.skills);
      return `<article class="community-card">
        <div class="community-head">
          <span class="community-avatar" aria-hidden="true">${initials(app.name)}</span>
          <div><strong>${esc(app.name || 'Unnamed volunteer')}</strong><small>${esc(x.city || 'No city')} · ${esc(x.availability || 'No availability')}</small></div>
          <span class="status status-${esc(app.status || 'pending')}">${esc(app.status || 'pending')}</span>
        </div>
        <div class="community-tags">${roles.map((role) => `<span>${esc(role)}</span>`).join('') || '<span>No role chosen</span>'}</div>
        <p class="community-meta">${esc(x.idea ? x.idea.slice(0, 130) : 'No idea shared yet.')}${x.eventChoice === 'yes' ? ' · Initiative interest' : ''}</p>
        <div class="community-actions">
          <button type="button" class="admin-btn admin-btn-quiet admin-btn-mini" data-open-app="${esc(app.id)}">View</button>
          <a class="admin-btn admin-btn-quiet admin-btn-mini" href="${esc(volunteerRequestLink(app))}" target="_blank" rel="noopener">WhatsApp</a>
          <button type="button" class="admin-btn admin-btn-danger admin-btn-mini" data-delete-application="${esc(app.id)}" aria-label="Delete application for ${esc(app.name || 'volunteer')}">Delete</button>
        </div>
      </article>`;
    }).join('');
    if (empty) empty.hidden = list.length !== 0;
  }

  /* ============================================================
     RENDER — CONTENT
     ============================================================ */
  const CONTENT_FIELDS = [
    ['heroTitle', 'Hero headline', 'text'],
    ['heroLead', 'Hero paragraph', 'textarea'],
    ['philosophyTitle', 'Philosophy headline', 'text'],
    ['philosophyLead', 'Philosophy paragraph', 'textarea'],
    ['opportunitiesTitle', 'Opportunities headline', 'text'],
    ['opportunitiesLead', 'Opportunities paragraph', 'textarea'],
    ['impactTitle', 'Community impact headline', 'text'],
    ['impactLead', 'Community impact paragraph', 'textarea'],
    ['joinTitle', 'Join section headline', 'text'],
    ['joinLead', 'Join section paragraph', 'textarea'],
    ['contactEmail', 'Public contact email', 'text']
  ];

  function renderContent(force = false) {
    const wrap = $('content-fields');
    if (!wrap) return;
    if (!wrap.dataset.built) {
      wrap.innerHTML = CONTENT_FIELDS.map(([key, label, type]) => `
        <label class="admin-field ${type === 'textarea' ? 'full' : ''}">
          <span>${esc(label)}</span>
          ${type === 'textarea'
            ? `<textarea data-content-key="${esc(key)}" rows="3" maxlength="600"></textarea>`
            : `<input type="text" data-content-key="${esc(key)}" maxlength="160">`}
          <small>Leave empty to use the built-in copy.</small>
        </label>`).join('');
      wrap.dataset.built = '1';
      wrap.addEventListener('input', () => { state.contentDirty = true; });
    }
    if (force || !state.contentDirty) {
      wrap.querySelectorAll('[data-content-key]').forEach((input) => {
        input.value = state.content[input.dataset.contentKey] || '';
      });
    }
    if ($('content-stamp')) {
      $('content-stamp').textContent = Object.values(state.content).some(Boolean) ? 'Custom copy is live' : 'Built-in copy';
    }
  }

  $('content-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const content = {};
    document.querySelectorAll('[data-content-key]').forEach((input) => {
      content[input.dataset.contentKey] = input.value.trim();
    });
    const button = $('content-save');
    const errorNode = $('content-error');
    if (errorNode) errorNode.textContent = '';
    if (button) { button.disabled = true; button.textContent = 'Saving…'; }
    try {
      const data = await api('saveContent', { content });
      state.content = data.content || content;
      state.contentDirty = false;
      renderContent(true);
      showToast('Public copy saved.');
    } catch (err) {
      if (errorNode) errorNode.textContent = err.message || 'Could not save public copy.';
      showToast(err.message || 'Could not save public copy.');
    } finally {
      if (button) { button.disabled = false; button.textContent = 'Save public copy'; }
    }
  });

  /* ============================================================
     RENDER — RATINGS
     ============================================================ */
  function ratingStarSpans(value) {
    const filled = Math.max(0, Math.min(5, Math.round(Number(value) || 0)));
    return [1, 2, 3, 4, 5].map((n) => `<span class="${n <= filled ? 'is-filled' : ''}">${n <= filled ? '★' : '☆'}</span>`).join('');
  }

  function pageLabel(page) {
    try {
      const url = new URL(page);
      return (url.pathname === '/' ? 'Home' : url.pathname) + (url.hash || '');
    } catch (_) {
      return page || '';
    }
  }

  function renderRatings() {
    const listNode = $('ratings-list');
    if (!listNode) return;
    const list = state.ratings;
    const summary = state.ratingSummary;
    const count = summary.count || list.length;
    const average = count ? Number(summary.average || 0) : 0;
    const breakdown = summary.breakdown || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

    if ($('ratings-average')) $('ratings-average').textContent = count ? average.toFixed(1) : '—';
    if ($('ratings-stars')) $('ratings-stars').textContent = count ? ratingStarSpans(average).replace(/<[^>]+>/g, '') : '☆☆☆☆☆';
    if ($('ratings-count')) $('ratings-count').textContent = count ? `${count} rating${count === 1 ? '' : 's'}` : 'No ratings yet';
    if ($('side-ratings')) $('side-ratings').textContent = String(count);
    if ($('ratings-status')) {
      $('ratings-status').textContent = count
        ? `${count} anonymous rating${count === 1 ? '' : 's'} received. Only stars, an optional idea and the page are stored.`
        : 'No ratings received yet.';
    }

    if ($('ratings-bars')) {
      $('ratings-bars').innerHTML = [5, 4, 3, 2, 1].map((n) => {
        const value = Number(breakdown[n] || 0);
        const pct = count ? Math.round((value / count) * 100) : 0;
        return `<div class="ratings-bar-row">
          <span>${n} ★</span>
          <span class="ratings-bar-track" aria-hidden="true"><i data-pct="${pct}"></i></span>
          <b>${value}</b>
        </div>`;
      }).join('');
      requestAnimationFrame(() => {
        document.querySelectorAll('#ratings-bars i[data-pct]').forEach((bar) => {
          bar.style.width = `${bar.dataset.pct}%`;
        });
      });
    }

    listNode.innerHTML = list.map((rating) => `
      <article class="rating-row">
        <div class="rating-row-head">
          <span class="rating-pill" aria-label="${esc(rating.rating)} out of 5">${ratingStarSpans(rating.rating)}</span>
          <time datetime="${esc(rating.createdAt || '')}">${esc(fmtDate(rating.createdAt))}</time>
        </div>
        ${rating.note ? `<p class="rating-idea"><span>Idea</span>${esc(rating.note)}</p>` : '<p class="rating-row-note">No idea shared — this part is optional.</p>'}
        ${rating.page ? `<small>${esc(pageLabel(rating.page))}</small>` : ''}
      </article>`).join('');
    const empty = $('ratings-empty');
    if (empty) empty.hidden = list.length !== 0;
    renderOverviewRatings();
    renderOverview();
  }

  async function loadRatings(quiet = true) {
    try {
      const data = await api('ratings');
      state.ratings = Array.isArray(data.ratings) ? data.ratings : [];
      state.ratingSummary = data.summary || {
        count: state.ratings.length,
        average: state.ratings.length
          ? state.ratings.reduce((sum, r) => sum + Number(r.rating || 0), 0) / state.ratings.length
          : 0,
        breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
      };
      state.ratingsLoaded = true;
      if (state.view === 'ratings') renderRatings();
      else { renderOverviewRatings(); renderOverview(); }
    } catch (err) {
      state.ratingsLoaded = true;
      if (!quiet) showToast(err.message || 'Could not load ratings.');
      if ($('ratings-status')) $('ratings-status').textContent = 'Could not load ratings. Check the backend connection, then refresh.';
    }
  }

  /* ============================================================
     RENDER — SETTINGS / ACCOUNT
     ============================================================ */
  function renderSettings() {
    const backend = API ? 'Google Apps Script + Google Sheet' : 'Local Express + SQLite';
    if ($('settings-backend')) $('settings-backend').textContent = backend;
    if ($('settings-admin-email')) $('settings-admin-email').textContent = state.config.adminEmail || 'Not configured';
    if ($('settings-whatsapp')) $('settings-whatsapp').textContent = state.config.whatsappNumber || 'Not configured';
    if ($('settings-email')) $('settings-email').textContent = state.config.gmailConfigured ? 'Gmail configured' : 'Email not configured';
    if ($('settings-sync')) $('settings-sync').textContent = state.lastSync ? `Last full sync ${fmtDate(state.lastSync)}` : 'No sync yet.';
    setConnection(state.lastSync !== null, state.lastSync ? 'Connected' : 'Disconnected');
  }

  function renderAccount() {
    if ($('account-activity')) $('account-activity').textContent = fmtDate(new Date().toISOString());
    if ($('account-backend')) $('account-backend').textContent = API ? 'Google Apps Script' : 'Local Express + SQLite';
  }

  /* ============================================================
     DATA LOADING
     ============================================================ */
  async function loadApplications(quiet = false) {
    if ($('registrations-status')) $('registrations-status').textContent = 'Loading registrations…';
    try {
      const data = await api('list');
      state.apps = Array.isArray(data.applications) ? data.applications : [];
      if (data.config) state.config = data.config;
      setConnection(true, 'Connected');
      renderOverview();
      if (state.view === 'registrations') renderRegistrations();
      if (state.view === 'community') renderCommunity();
      if (state.view === 'event-mode') renderInterested();
      if (!quiet) showToast('Registrations refreshed.');
    } catch (err) {
      setConnection(false, err.status === 401 ? 'Wrong password' : 'Sync failed');
      if ($('registrations-status')) {
        $('registrations-status').textContent = err.status === 401
          ? 'The admin password was rejected. Lock the dashboard and sign in again.'
          : 'Could not load registrations. Check the connection, then refresh.';
      }
      if (!quiet) showToast(err.message || 'Could not load registrations.');
      throw err;
    }
  }

  async function loadEvents(quiet = true) {
    try {
      const data = await api('events');
      state.events = Array.isArray(data.events) ? data.events : [];
      if (state.view === 'events') renderEvents();
      if (state.view === 'event-mode') renderEventMode();
      renderOverviewEvents();
    } catch (err) {
      if (!quiet) showToast(err.message || 'Could not load events.');
    }
  }

  async function loadEventRegisters(quiet = true) {
    try {
      const data = await api('eventRegisters');
      state.eventRegisters = Array.isArray(data.registrations) ? data.registrations : [];
      if (state.view === 'event-registers') renderEventRegisters();
      if ($('side-event-registers')) $('side-event-registers').textContent = String(state.eventRegisters.length);
    } catch (err) {
      if (!quiet) showToast(err.message || 'Could not load event registers.');
    }
  }

  async function loadPublicConfig() {
    try {
      const data = await api('publicConfig');
      if (data.eventMode) state.eventMode = { ...state.eventMode, ...data.eventMode };
      if (data.content) state.content = data.content;
      if (state.view === 'event-mode') renderEventMode();
      if (state.view === 'content') renderContent();
      renderOverviewMode();
    } catch (_) {
      // Event Mode falls back to its safe default (off) if the backend is older.
    }
  }

  async function loadEverything(quiet = false) {
    await loadApplications(quiet);
    await Promise.all([loadEvents(true), loadEventRegisters(true), loadPublicConfig(), loadRatings(true)]);
    state.lastSync = new Date().toISOString();
    renderOverview();
    if (state.view === 'registrations') renderRegistrations();
    if (state.view === 'community') renderCommunity();
    if (state.view === 'event-mode') renderEventMode();
    if (state.view === 'events') renderEvents();
    if (state.view === 'event-registers') renderEventRegisters();
    if (state.view === 'content') renderContent();
    if (state.view === 'ratings') renderRatings();
    if (state.view === 'settings') renderSettings();
  }

  async function refreshAll() {
    const button = $('refresh-btn');
    if (button) { button.disabled = true; button.textContent = 'Refreshing…'; }
    try {
      await loadEverything(true);
      showToast('Dashboard refreshed.');
    } catch (err) {
      showToast(err.message || 'Refresh failed.');
    } finally {
      if (button) { button.disabled = false; button.innerHTML = '<span aria-hidden="true">↻</span> Refresh'; }
    }
  }

  $('refresh-btn')?.addEventListener('click', refreshAll);
  $('settings-refresh')?.addEventListener('click', refreshAll);

  /* ============================================================
     EVENT MODE ACTIONS
     ============================================================ */
  ['event-mode-title', 'event-mode-description', 'event-mode-intro', 'event-mode-initiative'].forEach((id) => {
    $(id)?.addEventListener('input', () => { state.eventModeDirty = true; });
    $(id)?.addEventListener('change', () => { state.eventModeDirty = true; });
  });

  $('event-mode-toggle')?.addEventListener('change', () => {
    state.eventModeDirty = true;
    const on = $('event-mode-toggle').checked;
    if ($('event-mode-toggle-label')) $('event-mode-toggle-label').textContent = on ? 'Event participation on' : 'Event participation off';
    if ($('event-mode-state')) {
      $('event-mode-state').textContent = on ? 'On' : 'Off';
      $('event-mode-state').className = `mode-badge ${on ? 'is-on' : 'is-off'}`;
    }
  });

  $('event-mode-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = $('event-mode-save');
    const errorNode = $('event-mode-error');
    if (errorNode) errorNode.textContent = '';
    const payload = {
      enabled: !!$('event-mode-toggle')?.checked,
      title: $('event-mode-title')?.value.trim() || '',
      description: $('event-mode-description')?.value.trim() || '',
      intro: $('event-mode-intro')?.value.trim() || '',
      initiativeId: $('event-mode-initiative')?.value || ''
    };
    if (!payload.title) {
      if (errorNode) errorNode.textContent = 'Please give the initiative a title.';
      $('event-mode-title')?.focus();
      return;
    }
    if (button) { button.disabled = true; button.textContent = 'Saving…'; }
    try {
      const data = await api('saveEventMode', payload);
      state.eventMode = data.eventMode || { ...state.eventMode, ...payload, updatedAt: new Date().toISOString() };
      state.eventModeDirty = false;
      renderEventMode(true);
      renderOverviewMode();
      showToast(payload.enabled ? 'Event Mode is on. The initiative section is live.' : 'Event Mode is off. Existing responses were kept.');
    } catch (err) {
      if (errorNode) errorNode.textContent = err.message || 'Could not save Event Mode.';
      showToast(err.message || 'Could not save Event Mode.');
    } finally {
      if (button) { button.disabled = false; button.textContent = 'Save Event Mode'; }
    }
  });

  /* ============================================================
     REGISTRATION FILTERS + DRAWER
     ============================================================ */
  $('search-input')?.addEventListener('input', () => {
    state.search = $('search-input').value || '';
    state.page = 1;
    renderRegistrations();
  });
  $('filter-status')?.addEventListener('change', () => {
    state.status = $('filter-status').value || 'all';
    state.page = 1;
    renderRegistrations();
  });
  $('sort-order')?.addEventListener('change', () => {
    state.sort = $('sort-order').value || 'newest';
    state.page = 1;
    renderRegistrations();
  });
  $('page-size')?.addEventListener('change', () => {
    state.perPage = Number($('page-size').value) || 25;
    state.page = 1;
    renderRegistrations();
  });
  $('pagination-prev')?.addEventListener('click', () => {
    state.page = Math.max(1, state.page - 1);
    renderRegistrations();
  });
  $('pagination-next')?.addEventListener('click', () => {
    state.page += 1;
    renderRegistrations();
  });
  $('clear-filters')?.addEventListener('click', () => {
    state.search = '';
    state.status = 'all';
    state.sort = 'newest';
    state.page = 1;
    if ($('search-input')) $('search-input').value = '';
    if ($('filter-status')) $('filter-status').value = 'all';
    if ($('sort-order')) $('sort-order').value = 'newest';
    renderRegistrations();
  });

  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-delete-application]')) return;
    const open = event.target.closest('[data-open-app]');
    if (open) {
      event.preventDefault();
      const id = open.dataset.openApp;
      const app = state.apps.find((item) => item.id === id);
      if (app) openDrawer(app);
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const card = event.target.closest?.('.reg-card[data-open-app]');
    if (!card || event.target !== card) return;
    event.preventDefault();
    const app = state.apps.find((item) => item.id === card.dataset.openApp);
    if (app) openDrawer(app);
  });

  function emailNote(app) {
    if (app.status === 'accepted') {
      if (app.acceptanceEmailSentAt) return `<div class="email-note ok">✓ Acceptance email sent ${esc(fmtDate(app.acceptanceEmailSentAt))}</div>`;
      if (app.acceptanceEmailError) return `<div class="email-note bad">⚠ Email failed: ${esc(app.acceptanceEmailError)}</div>`;
      return '<div class="email-note">Accepted. Acceptance email not sent yet.</div>';
    }
    if (app.status === 'rejected') {
      if (app.rejectionEmailSentAt) return `<div class="email-note ok">✓ Rejection email sent ${esc(fmtDate(app.rejectionEmailSentAt))}</div>`;
      if (app.rejectionEmailError) return `<div class="email-note bad">⚠ Email failed: ${esc(app.rejectionEmailError)}</div>`;
      return '<div class="email-note">Rejected. Rejection email not sent yet.</div>';
    }
    return '';
  }

  function drawerMarkup(app) {
    const x = parseExtra(app);
    const status = app.status || 'pending';
    return `
      <section class="detail-card">
        <h3>Contact</h3>
        <div class="detail-grid">
          <div class="detail-item"><strong>Phone</strong><span>${esc(app.number || '—')}</span></div>
          <div class="detail-item"><strong>Email</strong><span>${esc(app.email || '—')}</span></div>
          <div class="detail-item"><strong>City / area</strong><span>${esc(x.city || '—')}</span></div>
          <div class="detail-item"><strong>Preferred contact</strong><span>${esc(x.contactPreference || '—')}</span></div>
        </div>
      </section>

      <section class="detail-card">
        <h3>Volunteer profile</h3>
        <div class="detail-grid">
          <div class="detail-item"><strong>Age</strong><span>${esc(app.age || '—')}</span></div>
          <div class="detail-item"><strong>Status</strong><span><span class="status status-${esc(status)}">${esc(status)}</span></span></div>
          <div class="detail-item"><strong>Availability</strong><span>${esc(x.availability || '—')}</span></div>
          <div class="detail-item"><strong>Experience</strong><span>${app.experience === 'yes' ? 'Yes' : 'No'}</span></div>
          <div class="detail-item full"><strong>Experience details</strong><span>${esc(app.experience === 'yes' ? (app.experienceDetails || '—') : 'No previous experience reported')}</span></div>
          <div class="detail-item full"><strong>Roles</strong><span>${esc(x.skills || '—')}</span></div>
          <div class="detail-item full"><strong>Heard about us</strong><span>${esc(x.hearAbout || '—')}</span></div>
          <div class="detail-item full"><strong>What they did before</strong><span>${esc(x.past || '—')}</span></div>
          <div class="detail-item full"><strong>Talents</strong><span>${esc(x.talents || '—')}</span></div>
          <div class="detail-item full"><strong>Their idea</strong><span>${esc(x.idea || '—')}</span></div>
          <div class="detail-item full"><strong>Business / project to grow</strong><span>${esc(x.business || '—')}</span></div>
          <div class="detail-item full"><strong>About them</strong><span>${esc(x.message || '—')}</span></div>
          <div class="detail-item full"><strong>Consent</strong><span>${esc(x.consent || 'Given in application')}</span></div>
        </div>
      </section>

      <section class="detail-card">
        <h3>Initiative</h3>
        <div class="detail-grid">
          <div class="detail-item"><strong>Interested</strong><span>${x.eventChoice === 'yes' ? 'Yes' : (x.eventChoice === 'no' ? 'No' : 'Not asked / no answer')}</span></div>
          <div class="detail-item"><strong>Availability</strong><span>${esc(x.eventAvailability || '—')}</span></div>
          <div class="detail-item full"><strong>Contribution</strong><span>${esc(x.eventInterest || '—')}</span></div>
          <div class="detail-item full"><strong>Their note</strong><span>${esc(x.eventDetails || '—')}</span></div>
        </div>
        <p class="form-note" style="margin-top:0.7rem">Initiative answers are kept even when Event Mode is later switched off.</p>
      </section>

      <section class="detail-card">
        <h3>Private admin notes</h3>
        <div class="notes-field">
          <label class="sr-only" for="admin-notes">Private notes for this registration</label>
          <textarea id="admin-notes" rows="4" maxlength="2000" placeholder="Only the HEAVEN admin team can see this.">${esc(app.adminNotes || '')}</textarea>
          <div class="detail-actions">
            <button type="button" class="admin-btn admin-btn-primary admin-btn-mini" data-save-notes="${esc(app.id)}">Save notes</button>
            <span class="form-note">Visible only in this dashboard.</span>
          </div>
        </div>
      </section>

      <section class="detail-card">
        <h3>Record</h3>
        <div class="detail-grid">
          <div class="detail-item"><strong>Submitted</strong><span>${esc(fmtDate(app.submittedAt))}</span></div>
          <div class="detail-item"><strong>Updated</strong><span>${esc(fmtDate(app.updatedAt))}</span></div>
          <div class="detail-item full"><strong>Application ID</strong><span>${esc(app.id || '—')}</span></div>
        </div>
        ${emailNote(app)}
      </section>

      <section class="detail-card">
        <h3>Actions</h3>
        <div class="detail-actions">
          <a class="admin-btn admin-btn-quiet" href="${esc(adminWaLink(app))}" target="_blank" rel="noopener">📤 Send details to my WhatsApp</a>
          <a class="admin-btn admin-btn-quiet" href="${esc(volunteerRequestLink(app))}" target="_blank" rel="noopener">💬 Ask volunteer for details</a>
          <button type="button" class="admin-btn admin-btn-quiet" data-copy-app="${esc(app.id)}">Copy details</button>
          <button type="button" class="admin-btn admin-btn-ok" data-set-status="accepted" ${status === 'accepted' ? 'disabled' : ''}>Accept + send email</button>
          <button type="button" class="admin-btn admin-btn-danger" data-set-status="rejected" ${status === 'rejected' ? 'disabled' : ''}>Reject</button>
          <button type="button" class="admin-btn admin-btn-quiet" data-set-status="pending" ${status === 'pending' ? 'disabled' : ''}>Mark pending</button>
          ${['accepted', 'rejected'].includes(status) ? `<button type="button" class="admin-btn admin-btn-quiet" data-resend-email="${esc(app.id)}">${status === 'rejected' ? 'Resend rejection email' : 'Resend acceptance email'}</button>` : ''}
          <button type="button" class="admin-btn admin-btn-danger" data-delete-application="${esc(app.id)}">Delete application</button>
        </div>
      </section>`;
  }

  function openDrawer(app) {
    const drawer = $('detail-drawer');
    const backdrop = $('drawer-backdrop');
    if (!drawer || !backdrop) return;
    state.drawerId = app.id;
    if ($('drawer-title')) $('drawer-title').textContent = app.name || 'Volunteer';
    if ($('drawer-body')) $('drawer-body').innerHTML = drawerMarkup(app);
    backdrop.hidden = false;
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('drawer-close')?.focus({ preventScroll: true }), 30);
    document.addEventListener('keydown', drawerKeydown);
  }

  function closeDrawer() {
    const drawer = $('detail-drawer');
    const backdrop = $('drawer-backdrop');
    if (!drawer || !backdrop) return;
    state.drawerId = null;
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    backdrop.hidden = true;
    document.body.style.overflow = '';
    document.removeEventListener('keydown', drawerKeydown);
  }

  function drawerKeydown(event) {
    const drawer = $('detail-drawer');
    if (!drawer) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeDrawer();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusables = Array.from(drawer.querySelectorAll('button:not([disabled]), a[href], input, textarea, select'))
      .filter((node) => node.getClientRects().length > 0);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  $('drawer-close')?.addEventListener('click', closeDrawer);
  $('drawer-backdrop')?.addEventListener('click', closeDrawer);

  async function changeStatus(id, status, button) {
    const app = state.apps.find((item) => item.id === id);
    if (!app) return;
    if (status === 'accepted') {
      const ok = await confirmAction({
        title: 'Accept this volunteer?',
        copy: `${app.name || 'This volunteer'} will be marked accepted and an acceptance email will be sent to ${app.email || 'their email'}.`,
        okLabel: 'Accept + send email'
      });
      if (!ok) return;
    }
    if (status === 'rejected') {
      const ok = await confirmAction({
        title: 'Reject this application?',
        copy: `${app.name || 'This volunteer'} will be marked rejected and a rejection email will be sent to ${app.email || 'their email'}. Their record stays in the database.`,
        okLabel: 'Reject + send email'
      });
      if (!ok) return;
    }
    if (button) button.disabled = true;
    try {
      const data = await api('setStatus', { id, status });
      const idx = state.apps.findIndex((item) => item.id === id);
      if (idx !== -1) state.apps[idx] = data.application || { ...app, status };
      refreshDerivedViews();
      const updated = state.apps.find((item) => item.id === id);
      if (updated && state.drawerId === id) openDrawer(updated);
      if (status === 'accepted') showToast(data.emailSent ? 'Accepted. Acceptance email sent.' : `Accepted, but email failed: ${data.emailError || 'check Gmail settings'}`);
      else if (status === 'rejected') showToast(data.emailSent ? 'Rejected. Rejection email sent.' : `Rejected, but email failed: ${data.emailError || 'check Gmail settings'}`);
      else showToast('Application marked pending.');
    } catch (err) {
      showToast(err.message || 'Action failed.');
    } finally {
      if (button) button.disabled = false;
    }
  }

  function refreshDerivedViews() {
    renderOverview();
    if (state.view === 'registrations') renderRegistrations();
    if (state.view === 'community') renderCommunity();
    if (state.view === 'event-mode') renderInterested();
  }

  document.addEventListener('click', async (event) => {
    const deleteAppButton = event.target.closest('[data-delete-application]');
    if (deleteAppButton) {
      const app = state.apps.find((item) => item.id === deleteAppButton.dataset.deleteApplication);
      if (!app) return;
      const ok = await confirmAction({
        title: 'Delete this application?',
        copy: `${app.name || 'This volunteer'}'s application will be permanently removed from the dashboard and database. This cannot be undone.`,
        okLabel: 'Delete application'
      });
      if (!ok) return;
      deleteAppButton.disabled = true;
      try {
        await api('deleteApplication', { id: app.id });
        state.apps = state.apps.filter((item) => item.id !== app.id);
        if (state.drawerId === app.id) closeDrawer();
        refreshDerivedViews();
        renderRegistrations();
        showToast('Application deleted.');
      } catch (err) {
        showToast(err.message || 'Could not delete the application.');
        deleteAppButton.disabled = false;
      }
      return;
    }
    const statusButton = event.target.closest('[data-set-status]');
    if (statusButton && state.drawerId) {
      await changeStatus(state.drawerId, statusButton.dataset.setStatus, statusButton);
      return;
    }

    const copyButton = event.target.closest('[data-copy-app]');
    if (copyButton) {
      const app = state.apps.find((item) => item.id === copyButton.dataset.copyApp);
      if (!app) return;
      await copyText(formatDetails(app));
      showToast('Application details copied.');
      return;
    }

    const saveNotes = event.target.closest('[data-save-notes]');
    if (saveNotes) {
      const id = saveNotes.dataset.saveNotes;
      const notes = $('admin-notes')?.value.trim() || '';
      saveNotes.disabled = true;
      try {
        const data = await api('saveNotes', { id, notes });
        const idx = state.apps.findIndex((item) => item.id === id);
        if (idx !== -1) state.apps[idx] = data.application || { ...state.apps[idx], adminNotes: notes };
        showToast('Private notes saved.');
      } catch (err) {
        showToast(err.message || 'Could not save notes.');
      } finally {
        saveNotes.disabled = false;
      }
      return;
    }

    const resend = event.target.closest('[data-resend-email]');
    if (resend) {
      const id = resend.dataset.resendEmail;
      const app = state.apps.find((item) => item.id === id);
      if (!app) return;
      const type = app.status === 'rejected' ? 'rejection' : 'acceptance';
      resend.disabled = true;
      try {
        const data = await api('resendEmail', { id, type });
        const idx = state.apps.findIndex((item) => item.id === id);
        if (idx !== -1) state.apps[idx] = data.application || state.apps[idx];
        refreshDerivedViews();
        const updated = state.apps.find((item) => item.id === id);
        if (updated && state.drawerId === id) openDrawer(updated);
        showToast(`${type === 'rejection' ? 'Rejection' : 'Acceptance'} email sent again.`);
      } catch (err) {
        showToast(err.message || 'Could not resend the email.');
      } finally {
        resend.disabled = false;
      }
    }
  });

  /* ============================================================
     CONFIRM DIALOG
     ============================================================ */
  let confirmResolver = null;
  function confirmAction({ title, copy, okLabel }) {
    const layer = $('confirm-layer');
    if (!layer) return Promise.resolve(window.confirm(copy || title));
    if ($('confirm-title')) $('confirm-title').textContent = title || 'Please confirm';
    if ($('confirm-copy')) $('confirm-copy').textContent = copy || '';
    if ($('confirm-ok')) $('confirm-ok').textContent = okLabel || 'Confirm';
    layer.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('confirm-cancel')?.focus({ preventScroll: true }), 30);
    return new Promise((resolve) => { confirmResolver = resolve; });
  }
  function closeConfirm(result) {
    const layer = $('confirm-layer');
    if (layer) layer.hidden = true;
    if (!state.drawerId) document.body.style.overflow = '';
    const resolve = confirmResolver;
    confirmResolver = null;
    if (resolve) resolve(result);
  }
  $('confirm-cancel')?.addEventListener('click', () => closeConfirm(false));
  $('confirm-ok')?.addEventListener('click', () => closeConfirm(true));
  document.querySelectorAll('[data-confirm-cancel]').forEach((node) => node.addEventListener('click', () => closeConfirm(false)));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('confirm-layer')?.hidden) closeConfirm(false);
  });

  /* ============================================================
     COMMUNITY FILTERS
     ============================================================ */
  $('community-search')?.addEventListener('input', () => {
    state.communitySearch = $('community-search').value || '';
    renderCommunity();
  });
  $('community-role')?.addEventListener('change', () => {
    state.communityRole = $('community-role').value || 'all';
    renderCommunity();
  });
  $('community-status')?.addEventListener('change', () => {
    state.communityStatus = $('community-status').value || 'all';
    renderCommunity();
  });

  /* ============================================================
     EXPORTS
     ============================================================ */
  function downloadCsv(rows, filename) {
    // Neutralize spreadsheet formula injection: a cell starting with =, +, -, @,
    // tab or CR can be evaluated as a formula when the admin opens the export.
    const safeCell = (value) => {
      const text = String(value ?? '');
      return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    };
    const csv = '\uFEFF' + rows.map((row) => row.map((value) => `"${safeCell(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function exportApplications() {
    const list = filteredApps();
    if (!list.length) { showToast('Nothing to export in this view.'); return; }
    const rows = [[
      'Name', 'Phone', 'Age', 'Email', 'City', 'Availability', 'Preferred contact', 'Roles', 'Experience',
      'Experience details', 'Past', 'Talents', 'Idea', 'Business / project', 'Message', 'Initiative interest',
      'Initiative contribution', 'Initiative availability', 'Initiative note', 'Admin notes', 'Status', 'Submitted', 'ID'
    ]];
    list.forEach((app) => {
      const x = parseExtra(app);
      rows.push([
        app.name, app.number, app.age, app.email, x.city, x.availability, x.contactPreference, x.skills,
        app.experience, app.experienceDetails, x.past, x.talents, x.idea, x.business, x.message,
        x.eventChoice, x.eventInterest, x.eventAvailability, x.eventDetails, app.adminNotes,
        app.status, app.submittedAt, app.id
      ]);
    });
    downloadCsv(rows, `heaven-applications-${new Date().toISOString().slice(0, 10)}.csv`);
    showToast(`${list.length} application${list.length === 1 ? '' : 's'} exported.`);
  }

  function exportRatings() {
    if (!state.ratings.length) { showToast('No ratings to export yet.'); return; }
    const rows = [['Rating', 'Idea', 'Page', 'Created at']];
    state.ratings.forEach((rating) => rows.push([rating.rating, rating.note || '', rating.page || '', rating.createdAt || '']));
    downloadCsv(rows, `heaven-ratings-${new Date().toISOString().slice(0, 10)}.csv`);
    showToast(`${state.ratings.length} rating${state.ratings.length === 1 ? '' : 's'} exported.`);
  }

  $('export-btn')?.addEventListener('click', () => {
    if (state.view === 'ratings') exportRatings();
    else if (state.view === 'event-registers') $('register-export')?.click();
    else exportApplications();
  });
  $('settings-export')?.addEventListener('click', exportApplications);
  $('settings-export-ratings')?.addEventListener('click', exportRatings);
  $('ratings-export')?.addEventListener('click', exportRatings);

  /* ============================================================
     AUTO REFRESH
     ============================================================ */
  $('auto-refresh')?.addEventListener('change', () => {
    clearInterval(state.autoTimer);
    if ($('auto-refresh').checked) {
      state.autoTimer = setInterval(() => {
        if (!$('dashboard') || $('dashboard').hidden) return;
        loadEverything(true).catch(() => {});
      }, 60000);
      showToast('Auto refresh on — every 60 seconds.');
    } else {
      showToast('Auto refresh off.');
    }
  });

  /* ============================================================
     PASSWORD / LOGIN / LOCK
     ============================================================ */
  $('password-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const current = $('password-current')?.value || '';
    const next = $('password-new')?.value || '';
    const confirm = $('password-confirm')?.value || '';
    const errorNode = $('password-error');
    if (errorNode) errorNode.textContent = '';
    if (current !== getPass()) {
      if (errorNode) errorNode.textContent = 'The current password does not match this session.';
      return;
    }
    if (next.length < 8) {
      if (errorNode) errorNode.textContent = 'The new password must be at least 8 characters.';
      return;
    }
    if (next !== confirm) {
      if (errorNode) errorNode.textContent = 'The new passwords do not match.';
      return;
    }
    const button = $('password-save');
    if (button) { button.disabled = true; button.textContent = 'Updating…'; }
    try {
      await api('changePassword', { newPassword: next });
      setPass(next);
      if ($('password-current')) $('password-current').value = '';
      if ($('password-new')) $('password-new').value = '';
      if ($('password-confirm')) $('password-confirm').value = '';
      showToast('Admin password updated. Use it next time you sign in.');
    } catch (err) {
      if (errorNode) errorNode.textContent = err.message || 'Could not update the password.';
      showToast(err.message || 'Could not update the password.');
    } finally {
      if (button) { button.disabled = false; button.textContent = 'Update password'; }
    }
  });

  function lock() {
    clearPass();
    clearInterval(state.autoTimer);
    closeDrawer();
    closeConfirm(false);
    state.apps = [];
    state.events = [];
    state.ratings = [];
    state.ratingSummary = { count: 0, average: 0, breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };
    state.ratingsLoaded = false;
    state.lastSync = null;
    state.eventModeDirty = false;
    state.contentDirty = false;
    if ($('dashboard')) $('dashboard').hidden = true;
    if ($('login-panel')) $('login-panel').hidden = false;
    if ($('admin-password')) $('admin-password').value = '';
    setConnection(false, 'Disconnected');
    $('login-error').textContent = '';
    setTimeout(() => $('admin-password')?.focus(), 40);
  }

  $('logout-btn')?.addEventListener('click', lock);
  $('account-lock')?.addEventListener('click', lock);

  async function login(password) {
    setPass(password);
    await loadEverything(true);
    state.lastSync = new Date().toISOString();
    if ($('login-panel')) $('login-panel').hidden = true;
    if ($('dashboard')) $('dashboard').hidden = false;
    if ($('login-error')) $('login-error').textContent = '';
    setView('overview', { scroll: false });
    renderOverview();
  }

  $('login-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const password = $('admin-password')?.value || '';
    const errorNode = $('login-error');
    const button = $('login-submit');
    if (errorNode) errorNode.textContent = '';
    if (!password) {
      if (errorNode) errorNode.textContent = 'Please enter the admin password.';
      return;
    }
    if (button) { button.disabled = true; button.textContent = 'Opening…'; }
    try {
      await login(password);
    } catch (err) {
      clearPass();
      setConnection(false, 'Not connected');
      if (errorNode) {
        errorNode.textContent = err.status === 401
          ? 'Wrong password. Please try again.'
          : (err.message || 'Could not open the dashboard. Check the backend connection.');
      }
    } finally {
      if (button) { button.disabled = false; button.textContent = 'Open dashboard'; }
    }
  });

  $('toggle-password')?.addEventListener('click', () => {
    const input = $('admin-password');
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    $('toggle-password').textContent = show ? 'Hide' : 'Show';
    $('toggle-password').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });

  /* ============================================================
     BOOT
     ============================================================ */
  chooseSavedPassword();
  function chooseSavedPassword() {
    const saved = getPass();
    if (!saved) {
      renderOverview();
      return;
    }
    login(saved).catch(() => {
      clearPass();
      if ($('dashboard')) $('dashboard').hidden = true;
      if ($('login-panel')) $('login-panel').hidden = false;
      if ($('login-error')) {
        $('login-error').textContent = 'Your saved session expired. Please sign in again.';
      }
    });
  }
})();
