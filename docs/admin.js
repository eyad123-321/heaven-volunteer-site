(() => {
  const loginPanel = document.getElementById('login-panel');
  const dashboard = document.getElementById('dashboard');
  const loginForm = document.getElementById('login-form');
  const loginError = document.getElementById('login-error');
  const passwordInput = document.getElementById('admin-password');
  const logoutBtn = document.getElementById('logout-btn');
  const refreshBtn = document.getElementById('refresh-btn');
  const filterStatus = document.getElementById('filter-status');
  const appsList = document.getElementById('apps-list');
  const appsEmpty = document.getElementById('apps-empty');
  const statsEl = document.getElementById('stats');
  const configInfo = document.getElementById('config-info');
  const toast = document.getElementById('toast');

  const STORAGE_KEY = 'heaven-admin-password';
  let apps = [];
  let config = {};

  function getPass() { return sessionStorage.getItem(STORAGE_KEY) || ''; }
  function setPass(p) { sessionStorage.setItem(STORAGE_KEY, p); }
  function clearPass() { sessionStorage.removeItem(STORAGE_KEY); }

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.remove('show'), 2600);
  }

  const API = window.HEAVEN_API_URL || '';

  async function api(action, payload = {}, opts = {}) {
    if (API) {
      const method = (opts.method || 'POST').toUpperCase();
      let res;
      if (method === 'GET') {
        const url = new URL(API);
        url.searchParams.set('action', action);
        url.searchParams.set('password', getPass());
        Object.entries(payload).forEach(([k,v]) => { if (v !== undefined && v !== null) url.searchParams.set(k, v); });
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

    // Local Node.js fallback
    const map = {
      list: ['/api/admin/applications', 'GET'],
      config: ['/api/admin/config', 'GET'],
      setStatus: [`/api/admin/applications/${encodeURIComponent(payload.id)}/status`, 'POST'],
      resendEmail: [`/api/admin/applications/${encodeURIComponent(payload.id)}/resend-email`, 'POST'],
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
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString();
  }

  function escapeHtml(str='') {
    return String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  function appCard(app) {
    const wa = app.whatsappLink || '#';
    const emailNote = app.status === 'accepted'
      ? (app.acceptanceEmailSentAt
          ? `<div class="email-note ok">Acceptance email sent: ${escapeHtml(fmtDate(app.acceptanceEmailSentAt))}</div>`
          : app.acceptanceEmailError
            ? `<div class="email-note bad">Email not sent: ${escapeHtml(app.acceptanceEmailError)}</div>`
            : `<div class="email-note">Accepted. Email not sent yet.</div>`)
      : '';
    return `<article class="app-card" data-id="${escapeHtml(app.id)}">
      <div class="app-head">
        <div>
          <div class="app-name">${escapeHtml(app.name)}</div>
          <div class="app-meta">${escapeHtml(app.email)} · ${escapeHtml(app.number)} · Submitted ${escapeHtml(fmtDate(app.submittedAt))}</div>
        </div>
        <span class="status ${escapeHtml(app.status)}">${escapeHtml(app.status)}</span>
      </div>
      <dl class="details">
        <div class="detail"><dt>Age</dt><dd>${escapeHtml(String(app.age))}</dd></div>
        <div class="detail"><dt>Experience</dt><dd>${app.experience === 'yes' ? 'Yes' : 'No'}</dd></div>
        <div class="detail full"><dt>Experience details</dt><dd>${escapeHtml(app.experience === 'yes' ? (app.experienceDetails || '-') : 'No previous experience reported')}</dd></div>
        <div class="detail full"><dt>More about them</dt><dd>${escapeHtml(app.more || '-')}</dd></div>
        <div class="detail"><dt>Application ID</dt><dd>${escapeHtml(app.id)}</dd></div>
        <div class="detail"><dt>Last update</dt><dd>${escapeHtml(fmtDate(app.updatedAt))}</dd></div>
      </dl>
      <div class="card-actions">
        <a class="btn btn-wa" href="${wa}" target="_blank" rel="noopener">Send to WhatsApp</a>
        <button class="btn btn-ghost" data-action="copy">Copy Details</button>
        <button class="btn btn-ok" data-action="accept" ${app.status === 'accepted' ? 'disabled' : ''}>Accept + Send Email</button>
        <button class="btn btn-danger" data-action="reject" ${app.status === 'rejected' ? 'disabled' : ''}>Reject</button>
        <button class="btn btn-ghost" data-action="pending" ${app.status === 'pending' ? 'disabled' : ''}>Mark Pending</button>
        ${app.status === 'accepted' ? '<button class="btn btn-ghost" data-action="resend">Resend Email</button>' : ''}
      </div>
      ${emailNote}
    </article>`;
  }

  function render() {
    const filter = filterStatus.value;
    const filtered = apps.filter(a => filter === 'all' ? true : a.status === filter);
    const counts = {
      all: apps.length,
      pending: apps.filter(a => a.status === 'pending').length,
      accepted: apps.filter(a => a.status === 'accepted').length,
      rejected: apps.filter(a => a.status === 'rejected').length
    };
    statsEl.innerHTML = `
      <div class="stat"><div class="label">Total</div><div class="value">${counts.all}</div></div>
      <div class="stat pending"><div class="label">Pending</div><div class="value">${counts.pending}</div></div>
      <div class="stat accepted"><div class="label">Accepted</div><div class="value">${counts.accepted}</div></div>
      <div class="stat rejected"><div class="label">Rejected</div><div class="value">${counts.rejected}</div></div>`;
    configInfo.textContent = `WhatsApp: ${config.whatsappNumber || '-'} · Admin email: ${config.adminEmail || '-'} · Gmail: ${config.gmailConfigured ? 'configured' : 'not configured (set .env)'}`;
    appsList.innerHTML = filtered.map(appCard).join('');
    appsEmpty.hidden = filtered.length !== 0;
  }

  async function load() {
    const data = await api('list');
    apps = data.applications || [];
    config = data.config || {};
    render();
  }

  async function login(password) {
    setPass(password);
    await load();
    loginPanel.hidden = true;
    dashboard.hidden = false;
    logoutBtn.hidden = false;
    loginError.textContent = '';
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.textContent = '';
    try {
      await login(passwordInput.value);
    } catch (err) {
      clearPass();
      loginError.textContent = err.status === 401 ? 'Wrong password.' : (err.message || 'Login failed.');
    }
  });

  logoutBtn.addEventListener('click', () => {
    clearPass();
    dashboard.hidden = true;
    loginPanel.hidden = false;
    logoutBtn.hidden = true;
    passwordInput.value = '';
    apps = [];
    appsList.innerHTML = '';
  });

  refreshBtn.addEventListener('click', async () => {
    refreshBtn.disabled = true;
    try { await load(); showToast('Refreshed'); }
    catch (err) { showToast(err.message || 'Refresh failed'); }
    finally { refreshBtn.disabled = false; }
  });

  filterStatus.addEventListener('change', render);

  appsList.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const card = btn.closest('.app-card');
    const id = card?.dataset.id;
    const action = btn.dataset.action;
    if (!id) return;

    btn.disabled = true;
    try {
      if (action === 'copy') {
        const app = apps.find(a => a.id === id);
        const text = app ? [
          'HEAVEN Volunteer Application',
          `Name: ${app.name}`,
          `Number: ${app.number}`,
          `Age: ${app.age}`,
          `Email: ${app.email}`,
          `Experience: ${app.experience === 'yes' ? 'Yes' : 'No'}`,
          `Experience details: ${app.experience === 'yes' ? (app.experienceDetails || '-') : '-'}`,
          `More: ${app.more || '-'}`,
          `Status: ${app.status}`,
          `Submitted: ${fmtDate(app.submittedAt)}`,
          `ID: ${app.id}`
        ].join('\n') : '';
        await navigator.clipboard.writeText(text);
        showToast('Details copied.');
      } else if (action === 'accept' || action === 'reject' || action === 'pending') {
        const status = action === 'accept' ? 'accepted' : action === 'reject' ? 'rejected' : 'pending';
        const data = await api('setStatus', { id, status });
        const idx = apps.findIndex(a => a.id === id);
        if (idx !== -1) apps[idx] = data.application;
        render();
        if (status === 'accepted') {
          if (data.emailSent) showToast('Volunteer accepted and email sent.');
          else showToast(`Accepted, but email failed: ${data.emailError || 'check config'}`);
        } else {
          showToast(`Application marked as ${status}.`);
        }
      } else if (action === 'resend') {
        const data = await api('resendEmail', { id });
        const idx = apps.findIndex(a => a.id === id);
        if (idx !== -1) apps[idx] = data.application;
        render();
        showToast('Acceptance email sent.');
      }
    } catch (err) {
      showToast(err.message || 'Action failed');
      render();
    }
  });

  // Auto-login if password saved
  if (getPass()) {
    login(getPass()).catch(() => {
      clearPass();
      loginPanel.hidden = false;
      dashboard.hidden = true;
      logoutBtn.hidden = true;
    });
  }
})();