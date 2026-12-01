(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const el = {
    loginPanel: $('login-panel'), dashboard: $('dashboard'), loginForm: $('login-form'),
    loginError: $('login-error'), password: $('admin-password'), togglePassword: $('toggle-password'),
    logout: $('logout-btn'), refresh: $('refresh-btn'), sidebarRefresh: $('sidebar-refresh'),
    exportBtn: $('export-btn'), sidebarExport: $('sidebar-export'), filter: $('filter-status'),
    sort: $('sort-order'), search: $('search-input'), autoRefresh: $('auto-refresh'),
    stats: $('stats'), appsList: $('apps-list'), appsEmpty: $('apps-empty'), toast: $('toast'),
    configInfo: $('last-updated'), connection: $('connection-status'), connectionRing: $('connection-ring'),
    bulkBar: $('bulk-bar'), selectedCount: $('selected-count'), clearSelection: $('clear-selection'),
    scrollRail: $('apps-scroll-rail'), scrollThumb: $('apps-scroll-thumb'),
    drawer: $('detail-drawer'), drawerBackdrop: $('drawer-backdrop'), drawerClose: $('drawer-close'),
    drawerTitle: $('drawer-title'), drawerBody: $('drawer-body'),
    ratingsPanel: $('ratings-panel'), ratingsSub: $('ratings-sub'), ratingsScore: $('ratings-score'),
    ratingsAverage: $('ratings-average'), ratingsStars: $('ratings-stars'), ratingsCount: $('ratings-count'),
    ratingsBars: $('ratings-bars'), ratingsList: $('ratings-list'), ratingsEmpty: $('ratings-empty'),
    sideRatings: $('side-ratings')
  };

  const STORAGE_KEY = 'heaven-admin-password';
  const API = window.HEAVEN_API_URL || '';
  let apps = [];
  let config = {};
  let selected = new Set();
  let activeView = 'all';
  let autoTimer = null;
  let drawerId = null;
  let ratings = [];
  let ratingsLoaded = false;
  let ratingsLoading = false;

  function getPass() { return sessionStorage.getItem(STORAGE_KEY) || ''; }
  function setPass(p) { sessionStorage.setItem(STORAGE_KEY, p); }
  function clearPass() { sessionStorage.removeItem(STORAGE_KEY); }

  function showToast(msg) {
    if (!el.toast) return;
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.toast.classList.remove('show'), 3000);
  }

  function setConnection(online, label) {
    if (!el.connection) return;
    el.connection.className = `connection ${online ? 'online' : 'offline'}`;
    const text = el.connection.querySelector('span');
    if (text) text.textContent = label || (online ? 'Connected' : 'Disconnected');
  }

  async function api(action, payload = {}, opts = {}) {
    if (API) {
      const method = (opts.method || 'POST').toUpperCase();
      let res;
      if (method === 'GET') {
        const url = new URL(API);
        url.searchParams.set('action', action);
        url.searchParams.set('password', getPass());
        Object.entries(payload).forEach(([k, v]) => { if (v !== undefined && v !== null) url.searchParams.set(k, v); });
        res = await fetch(url.toString(), { method: 'GET' });
      } else {
        res = await fetch(API, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action, password: getPass(), ...payload })
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        const err = new Error(data.error || 'Request failed');
        err.status = res.status;
        err.data = data;
        throw err;
      }
      return data;
    }

    // Local Node fallback
    const map = {
      list: ['/api/admin/applications', 'GET'],
      config: ['/api/admin/config', 'GET'],
      setStatus: [`/api/admin/applications/${encodeURIComponent(payload.id)}/status`, 'POST'],
      resendEmail: [`/api/admin/applications/${encodeURIComponent(payload.id)}/resend-email`, 'POST']
    };
    const [path, method] = map[action] || [action, opts.method || 'GET'];
    const res = await fetch(path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-admin-password': getPass(),
        ...(opts.headers || {})
      },
      body: method === 'GET' ? undefined : JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Request failed');
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function fmtDate(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString();
  }

  function escapeHtml(value = '') {
    return String(value ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function normalizePhone(value) {
    let digits = String(value || '').replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.startsWith('0')) digits = '20' + digits.slice(1);
    else if (digits.length === 9) digits = '20' + digits;
    return digits;
  }

  function parseExtra(app) {
    const raw = String(app.more || '');
    const result = {
      city: app.city || '', availability: app.availability || '', hearAbout: app.hearAbout || '',
      skills: app.skills || '', contactPreference: app.contactPreference || '',
      consent: app.consent || '', message: app.message || '',
      past: '', talents: '', idea: '', business: ''
    };
    const map = {
      'about me': 'message', 'message': 'message', 'more about them': 'message',
      'city / area': 'city', 'city': 'city', 'availability': 'availability',
      'heard about us': 'hearAbout', 'skills': 'skills', 'skills / roles': 'skills',
      'past': 'past', 'what did you do in the past': 'past',
      'talents': 'talents',
      'my idea': 'idea', 'idea': 'idea',
      'business / project to grow': 'business', 'business idea': 'business', 'business founding': 'business',
      'preferred contact': 'contactPreference', 'contact preference': 'contactPreference',
      'consent': 'consent'
    };
    const loose = [];
    raw.split(/\r?\n/).forEach(line => {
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
    return result;
  }

  function formatDetails(app) {
    const x = parseExtra(app);
    return [
      'HEAVEN Volunteer Application',
      `Name: ${app.name || '-'}`,
      `Number: ${app.number || '-'}`,
      `Age: ${app.age || '-'}`,
      `Email: ${app.email || '-'}`,
      `City / area: ${x.city || '-'}`,
      `Availability: ${x.availability || '-'}`,
      `Preferred contact: ${x.contactPreference || '-'}`,
      `Skills / roles: ${x.skills || '-'}`,
      `Heard about us: ${x.hearAbout || '-'}`,
      `Experience: ${app.experience === 'yes' ? 'Yes' : 'No'}`,
      `Experience details: ${app.experience === 'yes' ? (app.experienceDetails || '-') : '-'}`,
      `Past: ${x.past || '-'}`,
      `Talents: ${x.talents || '-'}`,
      `My idea: ${x.idea || '-'}`,
      `Business / project to grow: ${x.business || '-'}`,
      `About them: ${x.message || '-'}`,
      `Submitted: ${fmtDate(app.submittedAt)}`,
      `Status: ${app.status || 'pending'}`,
      `ID: ${app.id || '-'}`
    ].join('\n');
  }

  function adminWaLink(app) {
    if (app.whatsappLink) return app.whatsappLink;
    const number = (config.whatsappNumber || '201223572301').replace(/\D/g, '');
    const text = encodeURIComponent(formatDetails(app) + '\n\nPlease review this volunteer in the HEAVEN admin dashboard.');
    return `https://wa.me/${number}?text=${text}`;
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

  function needsFollowUp(app) {
    if (app.acceptanceEmailError || app.rejectionEmailError) return true;
    if (app.status === 'accepted' && !app.acceptanceEmailSentAt) return true;
    if (app.status === 'rejected' && !app.rejectionEmailSentAt) return true;
    if (app.status === 'pending' && app.submittedAt && Date.now() - new Date(app.submittedAt).getTime() > 2 * 86400000) return true;
    return false;
  }

  function counts() {
    const c = {
      all: apps.length,
      pending: apps.filter(a => a.status === 'pending').length,
      accepted: apps.filter(a => a.status === 'accepted').length,
      rejected: apps.filter(a => a.status === 'rejected').length,
      followup: apps.filter(needsFollowUp).length
    };
    return c;
  }

  function filteredApps() {
    const toolbarStatus = el.filter?.value || 'all';
    const view = toolbarStatus !== 'all' ? toolbarStatus : activeView;
    const q = (el.search?.value || '').trim().toLowerCase();
    let list = apps.filter(a => {
      if (view === 'followup' && !needsFollowUp(a)) return false;
      if (!['all', 'followup'].includes(view) && a.status !== view) return false;
      if (!q) return true;
      const x = parseExtra(a);
      return [a.name, a.email, a.number, a.age, x.city, x.availability, x.skills, x.talents, x.idea, x.business, x.contactPreference, a.more]
        .join(' ').toLowerCase().includes(q);
    });
    const sort = el.sort?.value || 'newest';
    list = [...list].sort((a, b) => {
      if (sort === 'oldest') return new Date(a.submittedAt) - new Date(b.submittedAt);
      if (sort === 'name') return String(a.name || '').localeCompare(String(b.name || ''));
      return new Date(b.submittedAt) - new Date(a.submittedAt);
    });
    return list;
  }

  function ratingStars(value) {
    const filled = Math.max(0, Math.min(5, Math.round(Number(value) || 0)));
    return '★★★★★'.slice(0, filled) + '☆☆☆☆☆'.slice(0, 5 - filled);
  }

  function starSpans(value) {
    const filled = Math.max(0, Math.min(5, Math.round(Number(value) || 0)));
    return [1, 2, 3, 4, 5].map((n) => `<span class="${n <= filled ? 'is-filled' : ''}" style="--i:${n - 1}">${n <= filled ? '★' : '☆'}</span>`).join('');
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
    if (!el.ratingsPanel) return;
    const list = Array.isArray(ratings) ? ratings : [];
    const count = list.length;
    const total = list.reduce((sum, r) => sum + (Number(r.rating) || 0), 0);
    const average = count ? total / count : 0;
    const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    list.forEach(r => {
      const n = Math.round(Number(r.rating) || 0);
      if (breakdown[n] != null) breakdown[n] += 1;
    });

    if (el.sideRatings) el.sideRatings.textContent = String(count);
    if (el.ratingsAverage) el.ratingsAverage.textContent = count ? average.toFixed(1) : '–';
    if (el.ratingsStars) el.ratingsStars.textContent = ratingStars(average);
    if (el.ratingsCount) el.ratingsCount.textContent = count ? `${count} rating${count === 1 ? '' : 's'}` : 'No ratings yet';
    if (el.ratingsScore) {
      el.ratingsScore.setAttribute('aria-label', count
        ? `Average ${average.toFixed(1)} out of 5 from ${count} rating${count === 1 ? '' : 's'}`
        : 'No ratings yet');
    }

    if (el.ratingsBars) {
      el.ratingsBars.innerHTML = [5, 4, 3, 2, 1].map(n => {
        const pct = count ? Math.round((breakdown[n] / count) * 100) : 0;
        return `<div class="ratings-bar-row">
          <span class="ratings-bar-label">${n} ★</span>
          <span class="ratings-bar-track" aria-hidden="true"><i data-pct="${pct}"></i></span>
          <b>${breakdown[n]}</b>
        </div>`;
      }).join('');
      el.ratingsBars.hidden = count === 0;
      if (window.requestAnimationFrame) {
        requestAnimationFrame(() => {
          el.ratingsBars.querySelectorAll('i[data-pct]').forEach(bar => {
            bar.style.width = `${bar.dataset.pct}%`;
          });
        });
      }
    }

    if (el.ratingsList) {
      el.ratingsList.innerHTML = list.slice(0, 100).map(r => `
        <article class="rating-row">
          <div class="rating-row-head">
            <span class="rating-pill" aria-label="${escapeHtml(String(r.rating))} out of 5">${starSpans(r.rating)}</span>
            <time datetime="${escapeHtml(r.createdAt || '')}">${escapeHtml(fmtDate(r.createdAt))}</time>
          </div>
          ${r.note ? `<p class="rating-idea"><span>Idea</span> ${escapeHtml(r.note)}</p>` : '<p class="rating-row-note">No idea shared — this part is optional.</p>'}
          ${r.page ? `<small>${escapeHtml(pageLabel(r.page))}</small>` : ''}
        </article>`).join('');
    }
    if (el.ratingsEmpty) el.ratingsEmpty.hidden = count !== 0;
  }

  async function loadRatings(quiet = true) {
    if (ratingsLoading) return;
    ratingsLoading = true;
    try {
      const data = await api('ratings');
      ratings = Array.isArray(data.ratings) ? data.ratings : [];
      ratingsLoaded = true;
      if (el.ratingsSub) el.ratingsSub.textContent = 'Ratings sent from the public site. Anonymous — no names or emails are stored.';
      renderRatings();
    } catch (err) {
      ratingsLoaded = true;
      ratings = [];
      renderRatings();
      if (el.ratingsSub) el.ratingsSub.textContent = 'Could not load ratings. Redeploy the Apps Script backend, then press Refresh.';
      if (!quiet) showToast(err.message || 'Could not load ratings.');
    } finally {
      ratingsLoading = false;
    }
  }

  function renderStats() {
    const c = counts();
    el.stats.innerHTML = `
      <div class="stat"><div><strong>${c.all}</strong><span>Total</span></div><i>◈</i></div>
      <div class="stat pending"><div><strong>${c.pending}</strong><span>Pending</span></div><i>◷</i></div>
      <div class="stat accepted"><div><strong>${c.accepted}</strong><span>Accepted</span></div><i>✓</i></div>
      <div class="stat rejected"><div><strong>${c.rejected}</strong><span>Rejected</span></div><i>×</i></div>
      <div class="stat followup"><div><strong>${c.followup}</strong><span>Follow-up</span></div><i>!</i></div>`;
    ['all', 'pending', 'accepted', 'rejected', 'followup'].forEach(k => {
      const node = $(`side-${k}`);
      if (node) node.textContent = String(c[k]);
    });
    const ratio = `${c.pending} pending · ${c.accepted} accepted · ${c.rejected} rejected`;
    if (el.connection) el.connection.title = ratio;
    if (el.connectionRing) {
      const total = Math.max(1, c.all);
      const pendingEnd = (c.pending / total) * 360;
      const acceptedEnd = pendingEnd + (c.accepted / total) * 360;
      const rejectedEnd = acceptedEnd + (c.rejected / total) * 360;
      el.connectionRing.style.setProperty('--ring-pending', `${pendingEnd.toFixed(2)}deg`);
      el.connectionRing.style.setProperty('--ring-accepted', `${acceptedEnd.toFixed(2)}deg`);
      el.connectionRing.style.setProperty('--ring-rejected', `${rejectedEnd.toFixed(2)}deg`);
      el.connectionRing.title = ratio;
    }
  }

  function renderBulkBar() {
    if (!el.bulkBar) return;
    el.bulkBar.hidden = selected.size === 0 || activeView === 'ratings';
    if (el.selectedCount) el.selectedCount.textContent = String(selected.size);
  }

  function emailNote(app) {
    if (app.status === 'accepted') {
      if (app.acceptanceEmailSentAt) return `<div class="email-note ok">✓ Acceptance email sent ${escapeHtml(fmtDate(app.acceptanceEmailSentAt))}</div>`;
      if (app.acceptanceEmailError) return `<div class="email-note bad">⚠ Email failed: ${escapeHtml(app.acceptanceEmailError)}</div>`;
      return '<div class="email-note">Accepted. Acceptance email not sent yet.</div>';
    }
    if (app.status === 'rejected') {
      if (app.rejectionEmailSentAt) return `<div class="email-note ok">✓ Rejection email sent ${escapeHtml(fmtDate(app.rejectionEmailSentAt))}</div>`;
      if (app.rejectionEmailError) return `<div class="email-note bad">⚠ Email failed: ${escapeHtml(app.rejectionEmailError)}</div>`;
      return '<div class="email-note">Rejected. Rejection email not sent yet — older records may need a manual resend after redeploy.</div>';
    }
    return '';
  }

  function resendLabel(app) {
    return app.status === 'rejected' ? 'Resend rejection email' : 'Resend acceptance email';
  }

  function appCard(app) {
    const x = parseExtra(app);
    const status = app.status || 'pending';
    const wa = escapeHtml(adminWaLink(app));
    const ask = escapeHtml(volunteerRequestLink(app));
    const snippet = x.idea
      ? `💡 ${x.idea.replace(/\s+/g, ' ').slice(0, 180)}`
      : (x.message ? x.message.replace(/\s+/g, ' ').slice(0, 180) : (app.more || 'No message yet.'));
    return `<article class="app-card ${selected.has(app.id) ? 'selected' : ''}" data-id="${escapeHtml(app.id)}">
      <div class="app-head">
        <div class="app-identity">
          <input class="app-check" type="checkbox" data-select="${escapeHtml(app.id)}" ${selected.has(app.id) ? 'checked' : ''} aria-label="Select ${escapeHtml(app.name || 'volunteer')}">
          <img class="app-avatar" src="assets/logo.jpg" alt="">
          <div>
            <div class="app-name">${escapeHtml(app.name || 'Unnamed volunteer')}</div>
            <div class="app-meta">${escapeHtml(app.email || '-')} · ${escapeHtml(app.number || '-')} · Submitted ${escapeHtml(fmtDate(app.submittedAt))}</div>
          </div>
        </div>
        <div class="app-status-wrap">
          <span class="status status-${escapeHtml(status)}">${escapeHtml(status)}</span>
          <button class="btn btn-mini btn-ghost" type="button" data-action="details">View details</button>
        </div>
      </div>
      <div class="app-chips">
        ${x.city ? `<span class="chip">📍 ${escapeHtml(x.city)}</span>` : ''}
        ${x.availability ? `<span class="chip strong">◷ ${escapeHtml(x.availability)}</span>` : ''}
        ${x.contactPreference ? `<span class="chip">✉ ${escapeHtml(x.contactPreference)}</span>` : ''}
        <span class="chip">${app.experience === 'yes' ? 'Experienced' : 'New volunteer'}</span>
        ${needsFollowUp(app) ? '<span class="chip strong">! Follow-up</span>' : ''}
      </div>
      <p class="app-snippet"><strong>About:</strong> ${escapeHtml(snippet)}${snippet.length >= 180 ? '…' : ''}</p>
      ${emailNote(app)}
      <div class="card-actions">
        <a class="btn btn-wa" href="${wa}" target="_blank" rel="noopener">📤 Send details to my WhatsApp</a>
        <a class="btn btn-wa" href="${ask}" target="_blank" rel="noopener">💬 Ask volunteer for details</a>
        <button class="btn btn-ghost" type="button" data-action="copy">Copy details</button>
        <button class="btn btn-ok" type="button" data-action="accept" ${status === 'accepted' ? 'disabled' : ''}>Accept + send email</button>
        <button class="btn btn-danger" type="button" data-action="reject" ${status === 'rejected' ? 'disabled' : ''}>Reject</button>
        <button class="btn btn-ghost" type="button" data-action="pending" ${status === 'pending' ? 'disabled' : ''}>Mark pending</button>
        ${['accepted', 'rejected'].includes(status) ? `<button class="btn btn-ghost" type="button" data-action="resend">${resendLabel(app)}</button>` : ''}
      </div>
    </article>`;
  }

  function render() {
    renderStats();
    const isRatings = activeView === 'ratings';
    const list = filteredApps();
    el.appsList.innerHTML = list.map(appCard).join('');
    el.appsEmpty.hidden = isRatings || list.length !== 0;

    const toolbar = document.querySelector('.toolbar-panel');
    const rail = document.querySelector('.apps-rail-wrap');
    if (toolbar) toolbar.hidden = isRatings;
    if (rail) rail.hidden = isRatings;
    if (el.ratingsPanel) el.ratingsPanel.hidden = !isRatings;

    renderBulkBar();
    const time = new Date().toLocaleTimeString();
    el.configInfo.textContent = `${apps.length} application${apps.length === 1 ? '' : 's'} loaded · WhatsApp ${config.whatsappNumber || '-'} · ${config.adminEmail || '-'} · Last sync ${time}`;
    if (isRatings) renderRatings();
    if (isRatings && !ratingsLoaded) loadRatings();
    if (window.requestAnimationFrame) requestAnimationFrame(updateScrollRail);
    else updateScrollRail();
  }

  async function load(quiet = false) {
    try {
      const data = await api('list');
      apps = data.applications || [];
      config = data.config || {};
      selected = new Set([...selected].filter(id => apps.some(a => a.id === id)));
      setConnection(true);
      render();
      if (!quiet) showToast('Applications refreshed.');
    } catch (err) {
      setConnection(false, 'Sync failed');
      throw err;
    }
  }

  async function login(password) {
    setPass(password);
    await load(true);
    el.loginPanel.hidden = true;
    el.dashboard.hidden = false;
    el.logout.hidden = false;
    el.loginError.textContent = '';
    loadRatings();
  }

  el.loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    el.loginError.textContent = '';
    try {
      await login(el.password.value);
    } catch (err) {
      clearPass();
      setConnection(false);
      el.loginError.textContent = err.status === 401 ? 'Wrong password. Please try again.' : (err.message || 'Could not open the dashboard.');
    }
  });

  el.togglePassword?.addEventListener('click', () => {
    const show = el.password.type === 'password';
    el.password.type = show ? 'text' : 'password';
    el.togglePassword.textContent = show ? 'Hide' : 'Show';
    el.togglePassword.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });

  el.logout?.addEventListener('click', () => {
    clearPass();
    selected.clear();
    closeDrawer();
    el.dashboard.hidden = true;
    el.loginPanel.hidden = false;
    el.logout.hidden = true;
    el.password.value = '';
    apps = [];
    ratings = [];
    ratingsLoaded = false;
    ratingsLoading = false;
    activeView = 'all';
    renderRatings();
    setConnection(false);
  });

  async function refresh() {
    el.refresh.disabled = true;
    try { await load(true); await loadRatings(true); showToast('Refreshed.'); }
    catch (err) { showToast(err.message || 'Refresh failed.'); }
    finally { el.refresh.disabled = false; }
  }
  el.refresh?.addEventListener('click', refresh);
  el.sidebarRefresh?.addEventListener('click', refresh);

  el.autoRefresh?.addEventListener('change', () => {
    clearInterval(autoTimer);
    if (el.autoRefresh.checked) {
      autoTimer = setInterval(() => {
        if (el.dashboard.hidden) return;
        load(true).catch(() => {});
        loadRatings(true);
      }, 60000);
      showToast('Auto refresh on — every 60 seconds.');
    } else {
      showToast('Auto refresh off.');
    }
  });

  function exportRatingsCSV() {
    if (!ratings.length) { showToast('No ratings to export yet.'); return; }
    const rows = [['Rating', 'Note', 'Page', 'Created at']];
    ratings.forEach(r => rows.push([r.rating, r.note || '', r.page || '', r.createdAt || '']));
    const csv = '\uFEFF' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `heaven-ratings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`${ratings.length} rating${ratings.length === 1 ? '' : 's'} exported.`);
  }

  function exportCSV() {
    if (activeView === 'ratings') { exportRatingsCSV(); return; }
    const list = filteredApps();
    if (!list.length) { showToast('Nothing to export in this view.'); return; }
    const rows = [['Name', 'Number', 'Age', 'Email', 'City', 'Availability', 'Preferred contact', 'Skills / roles', 'Experience', 'Experience details', 'Past', 'Talents', 'Idea', 'Business / project', 'Message', 'Status', 'Submitted', 'ID']];
    list.forEach(a => {
      const x = parseExtra(a);
      rows.push([a.name, a.number, a.age, a.email, x.city, x.availability, x.contactPreference, x.skills, a.experience, a.experienceDetails, x.past, x.talents, x.idea, x.business, x.message, a.status, a.submittedAt, a.id]);
    });
    const csv = '\uFEFF' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `heaven-applications-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`${list.length} applications exported.`);
  }
  el.exportBtn?.addEventListener('click', exportCSV);
  el.sidebarExport?.addEventListener('click', exportCSV);

  function updateSidebarActive() {
    document.querySelectorAll('.side-item[data-view]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === activeView && (el.filter.value === 'all' || activeView !== 'all'));
    });
  }

  function leaveRatings() {
    if (activeView !== 'ratings') return;
    activeView = 'all';
    updateSidebarActive();
  }

  document.querySelectorAll('.side-item[data-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      activeView = btn.dataset.view;
      if (el.filter) el.filter.value = ['pending', 'accepted', 'rejected'].includes(activeView) ? activeView : 'all';
      updateSidebarActive();
      render();
    });
  });
  el.filter?.addEventListener('change', () => {
    activeView = el.filter.value === 'all' ? 'all' : el.filter.value;
    updateSidebarActive();
    render();
  });
  el.search?.addEventListener('input', () => { leaveRatings(); render(); });
  el.sort?.addEventListener('change', () => { leaveRatings(); render(); });
  el.clearSelection?.addEventListener('click', () => { selected.clear(); render(); });

  el.appsList?.addEventListener('change', (e) => {
    const box = e.target.closest('[data-select]');
    if (!box) return;
    const id = box.dataset.select;
    if (box.checked) selected.add(id); else selected.delete(id);
    box.closest('.app-card')?.classList.toggle('selected', box.checked);
    renderBulkBar();
  });

  async function copyText(text) {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return; }
    } catch (_) {}
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (_) {}
    ta.remove();
  }

  async function setStatus(id, status, btn) {
    const app = apps.find(a => a.id === id);
    if (status === 'rejected' && !window.confirm(`Reject ${app?.name || 'this volunteer'}?`)) return;
    if (btn) btn.disabled = true;
    try {
      const data = await api('setStatus', { id, status });
      const idx = apps.findIndex(a => a.id === id);
      if (idx !== -1) apps[idx] = data.application || apps[idx];
      if (status === 'accepted') {
        showToast(data.emailSent ? 'Accepted. Acceptance email sent.' : `Accepted, but email failed: ${data.emailError || 'check Gmail config'}`);
      } else if (status === 'rejected') {
        showToast(data.emailSent ? 'Rejected. Rejection email sent.' : `Rejected, but email failed: ${data.emailError || 'check Gmail config'}`);
      } else {
        showToast('Application marked pending.');
      }
      render();
      if (drawerId === id) openDrawer(id);
    } catch (err) {
      showToast(err.message || 'Action failed.');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  document.querySelectorAll('[data-bulk]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const status = btn.dataset.bulk;
      const ids = [...selected];
      if (!ids.length) return;
      const label = status === 'accepted' ? 'accept' : 'reject';
      if (!window.confirm(`${label.charAt(0).toUpperCase() + label.slice(1)} ${ids.length} selected application${ids.length === 1 ? '' : 's'}?`)) return;
      btn.disabled = true;
      let done = 0;
      for (const id of ids) {
        try {
          const data = await api('setStatus', { id, status });
          const idx = apps.findIndex(a => a.id === id);
          if (idx !== -1) apps[idx] = data.application || apps[idx];
          done += 1;
        } catch (err) { showToast(err.message || 'One action failed.'); }
      }
      selected.clear();
      render();
      showToast(`${done} application${done === 1 ? '' : 's'} updated.`);
      btn.disabled = false;
    });
  });

  function openDrawer(id) {
    const app = apps.find(a => a.id === id);
    if (!app) return;
    drawerId = id;
    const x = parseExtra(app);
    el.drawerTitle.textContent = app.name || 'Volunteer';
    el.drawerBody.innerHTML = `
      <div class="detail-group detail-card">
        <h3>Contact</h3>
        <div class="detail-grid">
          <div class="detail-item"><strong>Phone</strong><span>${escapeHtml(app.number || '-')}</span></div>
          <div class="detail-item"><strong>Email</strong><span>${escapeHtml(app.email || '-')}</span></div>
          <div class="detail-item"><strong>City / area</strong><span>${escapeHtml(x.city || '-')}</span></div>
          <div class="detail-item"><strong>Preferred contact</strong><span>${escapeHtml(x.contactPreference || '-')}</span></div>
        </div>
      </div>
      <div class="detail-group detail-card">
        <h3>Volunteer profile</h3>
        <div class="detail-grid">
          <div class="detail-item"><strong>Age</strong><span>${escapeHtml(app.age || '-')}</span></div>
          <div class="detail-item"><strong>Status</strong><span>${escapeHtml(app.status || 'pending')}</span></div>
          <div class="detail-item"><strong>Availability</strong><span>${escapeHtml(x.availability || '-')}</span></div>
          <div class="detail-item"><strong>Experience</strong><span>${app.experience === 'yes' ? 'Yes' : 'No'}</span></div>
          <div class="detail-item full"><strong>Experience details</strong><span>${escapeHtml(app.experience === 'yes' ? (app.experienceDetails || '-') : 'No previous experience reported')}</span></div>
          <div class="detail-item full"><strong>Skills / roles</strong><span>${escapeHtml(x.skills || '-')}</span></div>
          <div class="detail-item full"><strong>Heard about us</strong><span>${escapeHtml(x.hearAbout || '-')}</span></div>
          <div class="detail-item full"><strong>What they did in the past</strong><span>${escapeHtml(x.past || '-')}</span></div>
          <div class="detail-item full"><strong>Talents</strong><span>${escapeHtml(x.talents || '-')}</span></div>
          <div class="detail-item full"><strong>Their idea</strong><span>${escapeHtml(x.idea || '-')}</span></div>
          <div class="detail-item full"><strong>Business / project to grow</strong><span>${escapeHtml(x.business || '-')}</span></div>
          <div class="detail-item full"><strong>About them</strong><span>${escapeHtml(x.message || app.more || '-')}</span></div>
          <div class="detail-item full"><strong>Consent</strong><span>${escapeHtml(x.consent || 'Given in application')}</span></div>
        </div>
      </div>
      <div class="detail-group detail-card">
        <h3>Record</h3>
        <div class="detail-grid">
          <div class="detail-item"><strong>Submitted</strong><span>${escapeHtml(fmtDate(app.submittedAt))}</span></div>
          <div class="detail-item"><strong>Updated</strong><span>${escapeHtml(fmtDate(app.updatedAt))}</span></div>
          <div class="detail-item full"><strong>Application ID</strong><span>${escapeHtml(app.id || '-')}</span></div>
        </div>
        ${emailNote(app)}
      </div>
      <div class="detail-group detail-card">
        <h3>Quick actions</h3>
        <div class="detail-actions">
          <a class="btn btn-wa" href="${escapeHtml(adminWaLink(app))}" target="_blank" rel="noopener">📤 Send full details to my WhatsApp</a>
          <a class="btn btn-wa" href="${escapeHtml(volunteerRequestLink(app))}" target="_blank" rel="noopener">💬 Ask volunteer for more details</a>
          <button class="btn btn-ghost" type="button" data-action="copy">Copy details</button>
          <button class="btn btn-ok" type="button" data-action="accept" ${app.status === 'accepted' ? 'disabled' : ''}>Accept + send email</button>
          <button class="btn btn-danger" type="button" data-action="reject" ${app.status === 'rejected' ? 'disabled' : ''}>Reject</button>
          <button class="btn btn-ghost" type="button" data-action="pending" ${app.status === 'pending' ? 'disabled' : ''}>Mark pending</button>
          ${['accepted', 'rejected'].includes(app.status) ? `<button class="btn btn-ghost" type="button" data-action="resend">${resendLabel(app)}</button>` : ''}
        </div>
      </div>`;
    el.drawerBackdrop.hidden = false;
    el.drawer.classList.add('open');
    el.drawer.setAttribute('aria-hidden', 'false');
    el.drawerClose.focus();
  }

  function closeDrawer() {
    drawerId = null;
    el.drawer.classList.remove('open');
    el.drawer.setAttribute('aria-hidden', 'true');
    el.drawerBackdrop.hidden = true;
  }
  el.drawerClose?.addEventListener('click', closeDrawer);
  el.drawerBackdrop?.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drawerId) closeDrawer(); });

  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const card = btn.closest('.app-card') || (drawerId ? el.drawerBody : null);
    const id = card?.dataset.id || (card === el.drawerBody ? drawerId : null);
    if (!id) return;
    const action = btn.dataset.action;
    const app = apps.find(a => a.id === id);
    if (!app) return;
    if (action === 'details') { openDrawer(id); return; }
    if (action === 'copy') { await copyText(formatDetails(app)); showToast('Details copied.'); return; }
    if (['accept', 'reject', 'pending'].includes(action)) {
      const status = action === 'accept' ? 'accepted' : action === 'reject' ? 'rejected' : 'pending';
      await setStatus(id, status, btn);
      return;
    }
    if (action === 'resend') {
      btn.disabled = true;
      try {
        const type = app.status === 'rejected' ? 'rejection' : 'acceptance';
        const data = await api('resendEmail', { id, type });
        const idx = apps.findIndex(a => a.id === id);
        if (idx !== -1) apps[idx] = data.application || apps[idx];
        render();
        if (drawerId === id) openDrawer(id);
        const label = type === 'rejection' ? 'Rejection' : 'Acceptance';
        showToast(`${label} email sent again.`);
      } catch (err) { showToast(err.message || 'Could not resend email.'); }
      finally { btn.disabled = false; }
    }
  });

  /* Decorative scroll progress for the applications list. */
  function updateScrollRail() {
    const wrap = document.querySelector('.apps-rail-wrap');
    if (!wrap || !el.scrollRail || !el.scrollThumb || el.dashboard.hidden) return;
    const rect = wrap.getBoundingClientRect();
    const visible = rect.height > window.innerHeight * 0.85 && rect.bottom > 0
      && rect.top < window.innerHeight && el.appsList.childElementCount > 0;
    el.scrollRail.classList.toggle('is-visible', visible);
    if (!visible) return;
    const span = Math.max(1, rect.height - window.innerHeight * 0.5);
    const progress = Math.max(0, Math.min(1, (window.innerHeight * 0.5 - rect.top) / span));
    const travel = Math.max(0, el.scrollRail.clientHeight - el.scrollThumb.offsetHeight);
    el.scrollThumb.style.transform = `translateY(${(progress * travel).toFixed(1)}px)`;
  }
  let railQueued = false;
  function queueScrollRail() {
    if (railQueued) return;
    railQueued = true;
    requestAnimationFrame(() => { railQueued = false; updateScrollRail(); });
  }
  window.addEventListener('scroll', queueScrollRail, { passive: true });
  window.addEventListener('resize', queueScrollRail, { passive: true });

  /* Pointer/touch depth on stat cards, application cards and drawer detail cards. */
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tiltSelector = '.stat, .app-card, .detail-card';
  let tiltCard = null;
  function closestTilt(target) {
    return target && target.closest ? target.closest(tiltSelector) : null;
  }
  function resetTilt(card) {
    if (!card) return;
    card.style.removeProperty('--tilt-x');
    card.style.removeProperty('--tilt-y');
    card.style.removeProperty('--tilt-scale');
  }
  document.addEventListener('pointermove', (event) => {
    if (reduceMotion.matches) return;
    const card = closestTilt(event.target);
    if (card !== tiltCard) { resetTilt(tiltCard); tiltCard = card; }
    if (!card) return;
    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    const max = event.pointerType === 'touch' ? 4 : 6;
    card.style.setProperty('--tilt-y', `${((nx - 0.5) * max * 2).toFixed(2)}deg`);
    card.style.setProperty('--tilt-x', `${((0.5 - ny) * max * 2).toFixed(2)}deg`);
  }, { passive: true });
  document.addEventListener('pointerdown', (event) => {
    if (reduceMotion.matches) return;
    const card = closestTilt(event.target);
    if (card) card.style.setProperty('--tilt-scale', '0.994');
  }, { passive: true });
  const releaseTilt = (event) => {
    const card = closestTilt(event.target) || tiltCard;
    if (card) card.style.removeProperty('--tilt-scale');
  };
  document.addEventListener('pointerup', releaseTilt, { passive: true });
  document.addEventListener('pointercancel', releaseTilt, { passive: true });
  window.addEventListener('blur', () => { resetTilt(tiltCard); tiltCard = null; });
  document.documentElement.addEventListener('pointerleave', () => { resetTilt(tiltCard); tiltCard = null; });

  /* Mission orb: lazy module import after load, CSS fallback otherwise. */
  const orbStage = $('admin-orb-stage');
  let orbTried = false;
  function startAdminOrb() {
    if (!orbStage || orbTried) return;
    orbTried = true;
    if (reduceMotion.matches || !window.WebGLRenderingContext) {
      orbStage.classList.add('is-fallback');
      return;
    }
    import('./admin-3d.js')
      .then(module => module.initAdminOrb(orbStage))
      .catch(() => orbStage.classList.add('is-fallback'));
  }
  if (document.readyState === 'complete') startAdminOrb();
  else window.addEventListener('load', startAdminOrb, { once: true });

  if (getPass()) {
    login(getPass()).catch(() => {
      clearPass();
      setConnection(false);
      el.dashboard.hidden = true;
      el.loginPanel.hidden = false;
      el.logout.hidden = true;
    });
  }
})();
