(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const form = $('interest-form');
  const success = $('form-success');
  const status = $('form-status');
  const submitBtn = $('submit-btn');
  const submitText = submitBtn ? submitBtn.querySelector('span') : null;

  const params = new URLSearchParams(window.location.search);
  const eventId = (params.get('event') || '').trim().slice(0, 80);
  const eventTitle = (params.get('title') || '').trim().slice(0, 140);

  if (eventTitle) {
    const chip = $('event-chip-text');
    const heading = $('page-title');
    if (chip) chip.textContent = eventTitle;
    if (heading) heading.textContent = `Express your interest in ${eventTitle}.`;
    document.title = `Express your interest — ${eventTitle} · HEAVEN`;
  }

  const field = (name) => form ? form.elements.namedItem(name) : null;
  const errorNode = (name) => document.querySelector(`[data-error-for="${name}"]`);

  // The local Express server owns the API on localhost, so a developer run
  // never needs the published Apps Script endpoint.
  const onLocalhost = /^(localhost|127(?:\.\d+){3}|\[::1\])$/i.test(window.location.hostname);
  const remoteApi = typeof window.HEAVEN_API_URL === 'string' ? window.HEAVEN_API_URL : '';
  const apiMissing = !onLocalhost && !remoteApi;

  if (apiMissing && submitBtn) {
    submitBtn.disabled = true;
    if (submitText) submitText.textContent = 'Sign-up unavailable';
    if (status) status.textContent = 'Expressions of interest are temporarily unavailable. Please message the HEAVEN team on WhatsApp and we will add you by hand.';
  }

  function clearErrors() {
    form?.querySelectorAll('.invalid').forEach((el) => {
      el.classList.remove('invalid');
      el.removeAttribute('aria-invalid');
    });
    form?.querySelectorAll('[data-error-for]').forEach((el) => { el.textContent = ''; });
    if (status && !apiMissing) status.textContent = '';
  }

  function setError(name, message) {
    const input = field(name);
    if (input) {
      input.classList.add('invalid');
      input.setAttribute('aria-invalid', 'true');
    }
    const node = errorNode(name);
    if (node) node.textContent = message;
  }

  function read() {
    const value = (name) => String(field(name)?.value ?? '').trim();
    const activities = Array.from(form?.querySelectorAll('input[name="activity"]:checked') || [])
      .map((el) => String(el.value || '').trim()).filter(Boolean);
    const attendMore = value('attendMore').slice(0, 1200);
    const motivation = [activities.join(', '), attendMore].filter(Boolean).join(' — ').slice(0, 1200);
    return {
      eventId,
      eventTitle,
      name: value('name').slice(0, 120),
      email: value('email').toLowerCase().slice(0, 160),
      age: value('age'),
      city: value('city').slice(0, 120),
      phone: value('phone').slice(0, 24),
      availability: value('availability').slice(0, 80),
      activities,
      attendMore,
      motivation,
      hobbies: value('hobbies').slice(0, 600),
      details: value('details').slice(0, 800),
      consent: field('consent')?.checked ? 'yes' : '',
      website: value('website')
    };
  }

  function validate(data) {
    clearErrors();
    const errors = {};
    if (!data.name) errors.name = 'Please tell us your name.';
    if (!data.email) errors.email = 'Please add your email.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.email = 'Please check the email address.';
    if (data.age && (!/^\d{1,3}$/.test(data.age) || Number(data.age) < 10 || Number(data.age) > 100)) {
      errors.age = 'Age should be between 10 and 100.';
    }
    if (data.phone && !/^[0-9+\-\s()]{7,24}$/.test(data.phone)) errors.phone = 'Please check the phone number.';
    if (!data.activities || !data.activities.length) errors.activities = 'Please choose at least one way you can help.';
    if (!data.attendMore) errors.attendMore = 'Tell us a little more about what you can do in the choices you picked.';
    else if (data.attendMore.length < 12) errors.attendMore = 'A little more detail helps us plan.';
    if (data.consent !== 'yes') errors.consent = 'Please confirm we may contact you.';

    const keys = Object.keys(errors);
    keys.forEach((key) => {
      if (key === 'activities') {
        $('activities-field')?.classList.add('invalid');
        form?.querySelectorAll('input[name="activity"]').forEach((box) => {
          box.setAttribute('aria-invalid', 'true');
          box.setAttribute('aria-describedby', 'err-activities');
        });
        const node = errorNode('activities');
        if (node) node.textContent = errors.activities;
      } else {
        setError(key, errors[key]);
      }
    });
    if (keys.length) {
      const first = keys[0] === 'activities'
        ? form?.querySelector('input[name="activity"]')
        : field(keys[0]);
      if (first) first.focus();
      return false;
    }
    return true;
  }

  async function submit(event) {
    event.preventDefault();
    if (!form) return;
    if (apiMissing) return;
    const data = read();
    if (!validate(data)) return;

    const api = onLocalhost ? '' : remoteApi;
    const localUrl = '/api/event-interest';
    if (submitBtn) submitBtn.disabled = true;
    if (submitText) submitText.textContent = 'Sending…';
    if (status) status.textContent = '';

    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 20000) : 0;

    try {
      let res;
      if (api) {
        // text/plain keeps this a simple cross-origin request to Apps Script.
        res = await fetch(api, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'eventInterest', ...data }),
          signal: controller ? controller.signal : undefined
        });
      } else {
        res = await fetch(localUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
          signal: controller ? controller.signal : undefined
        });
      }
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || payload.ok === false) {
        const message = payload.error || 'We could not send your interest. Please try again.';
        if (status) status.textContent = message;
        if (payload.errors) {
          Object.keys(payload.errors).forEach((key) => {
            setError(key === 'motivation' ? 'attendMore' : key, payload.errors[key]);
          });
        }
        return;
      }
      form.hidden = true;
      if (success) {
        const chip = $('event-chip');
        if (chip) chip.hidden = true;
        success.hidden = false;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        success.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
        const heading = success.querySelector('h2');
        if (heading) heading.focus();
      }
    } catch (_) {
      if (status) {
        status.textContent = controller && controller.signal.aborted
          ? 'That took too long. Please check your connection and try again.'
          : 'The connection failed. Please check your internet and try again.';
      }
    } finally {
      if (timer) window.clearTimeout(timer);
      if (submitBtn) submitBtn.disabled = false;
      if (submitText) submitText.textContent = 'Send my interest';
    }
  }

  form?.addEventListener('submit', submit);
  form?.querySelectorAll('input, select, textarea').forEach((input) => {
    input.addEventListener('input', () => {
      input.classList.remove('invalid');
      const node = errorNode(input.name);
      if (node) node.textContent = '';
    });
  });
  form?.querySelectorAll('input[name="activity"]').forEach((box) => {
    box.addEventListener('change', () => {
      if (form.querySelector('input[name="activity"]:checked')) {
        $('activities-field')?.classList.remove('invalid');
        form.querySelectorAll('input[name="activity"]').forEach((el) => {
          el.removeAttribute('aria-invalid');
          el.removeAttribute('aria-describedby');
        });
        const node = errorNode('activities');
        if (node) node.textContent = '';
      }
    });
  });
})();
