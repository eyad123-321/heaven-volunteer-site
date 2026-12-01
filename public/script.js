(() => {
  'use strict';

  const header = document.getElementById('site-header');
  const progress = document.getElementById('scroll-progress');
  const intro = document.getElementById('home');
  const onScroll = () => {
    const y = window.scrollY;
    if (header) {
      header.classList.toggle('scrolled', y > 20);
      const overIntro = intro ? intro.getBoundingClientRect().bottom > header.offsetHeight : y < 200;
      header.classList.toggle('on-dark', overIntro);
    }
    if (progress) {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.width = (h > 0 ? (y / h) * 100 : 0) + '%';
    }
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  const menuToggle = document.getElementById('menu-toggle');
  const siteNav = document.getElementById('site-nav');
  if (menuToggle && siteNav) {
    const closeMenu = () => {
      menuToggle.setAttribute('aria-expanded', 'false');
      siteNav.classList.remove('open');
      document.body.style.overflow = '';
    };
    menuToggle.addEventListener('click', () => {
      const open = menuToggle.getAttribute('aria-expanded') === 'true';
      menuToggle.setAttribute('aria-expanded', String(!open));
      siteNav.classList.toggle('open', !open);
      document.body.style.overflow = !open ? 'hidden' : '';
    });
    siteNav.querySelectorAll('a').forEach(a => a.addEventListener('click', closeMenu));
    document.addEventListener('click', (e) => {
      if (menuToggle.getAttribute('aria-expanded') === 'true' && !siteNav.contains(e.target) && !menuToggle.contains(e.target)) closeMenu();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
    window.addEventListener('resize', () => { if (window.innerWidth > 760) closeMenu(); });
  }

  const orbitLinks = Array.from(document.querySelectorAll('.orbit-rail a'));
  if (orbitLinks.length) {
    const orbitSections = orbitLinks
      .map(link => document.querySelector(link.getAttribute('href')))
      .filter(Boolean);
    const updateOrbit = () => {
      const focusY = window.innerHeight * 0.5;
      let activeId = '';
      let bestDistance = Infinity;
      orbitSections.forEach((section) => {
        const rect = section.getBoundingClientRect();
        const nearestY = Math.min(Math.max(focusY, rect.top), rect.bottom);
        const distance = Math.abs(nearestY - focusY);
        if (distance < bestDistance) { bestDistance = distance; activeId = section.id; }
      });
      orbitLinks.forEach((link) => {
        const isActive = link.getAttribute('href') === '#' + activeId;
        link.classList.toggle('active', isActive);
        if (isActive) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    };
    updateOrbit();
    window.addEventListener('scroll', updateOrbit, { passive: true });
    window.addEventListener('resize', updateOrbit, { passive: true });
  }

  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          window.dispatchEvent(new Event('heaven:layout'));
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    reveals.forEach(el => io.observe(el));
  } else {
    reveals.forEach(el => el.classList.add('visible'));
  }
  reveals.forEach(el => el.addEventListener('transitionend', (event) => {
    if (event.target === el && event.propertyName === 'transform') window.dispatchEvent(new Event('heaven:layout'));
  }));

  const counters = document.querySelectorAll('.counter[data-target]');
  if (counters.length && 'IntersectionObserver' in window) {
    const cio = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const target = Number(el.dataset.target || 0);
        const start = performance.now();
        const tick = (now) => {
          const p = Math.min((now - start) / 1400, 1);
          el.textContent = String(Math.round(target * (1 - Math.pow(1 - p, 3))));
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        cio.unobserve(el);
      });
    }, { threshold: 0.5 });
    counters.forEach(c => cio.observe(c));
  }

  // Native scroll stays in the browser; the intro and interactions only react to it.
  import('./scroll-engine.js').then((module) => module.initSmoothScroll()).catch(() => {});
  Promise.all([
    import('./background-engine.js'),
    import('./intro-engine.js?v=20261201-story'),
    import('./interaction-engine.js')
  ]).then(([backgroundModule, introModule, interactionModule]) => {
    backgroundModule.initBackground();
    introModule.initIntro();
    interactionModule.initInteractions();
  }).catch(() => {});
  import('./rating-engine.js?v=20261201-story').then((module) => module.initRating()).catch(() => {});

  document.querySelectorAll('.faq-q').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = btn.closest('.faq-item');
      if (!item) return;
      const panel = item.querySelector('.faq-panel');
      const open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      item.classList.toggle('open', !open);
      if (panel) panel.hidden = open;
      window.dispatchEvent(new Event('heaven:layout'));
    });
  });

  const toast = document.getElementById('toast');
  const showToast = (msg) => {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    toast.setAttribute('aria-hidden', 'false');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => { toast.classList.remove('show'); toast.setAttribute('aria-hidden', 'true'); }, 3000);
  };

  const form = document.getElementById('volunteer-form');
  const fld = (name) => form?.elements.namedItem(name);
  const success = document.getElementById('form-success');
  const successMessage = document.getElementById('success-message');
  const sendAnother = document.getElementById('send-another');
  const notifyLink = document.getElementById('notify-whatsapp');
  const retryBtn = document.getElementById('retry-submit');
  const syncNote = document.getElementById('sync-note');
  const expDetails = document.getElementById('experience-details');
  const expText = document.getElementById('experience-text');
  const expRadios = document.querySelectorAll('input[name="experience"]');

  const PENDING_KEY = 'heaven-pending-applications';
  let latestPayload = null;

  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

  function readPending() {
    try { return JSON.parse(localStorage.getItem(PENDING_KEY) || '[]'); } catch (_) { return []; }
  }
  function savePending(payload) {
    try {
      const all = readPending().filter(p => p.clientId !== payload.clientId);
      all.push({ clientId: payload.clientId, payload, savedAt: new Date().toISOString() });
      localStorage.setItem(PENDING_KEY, JSON.stringify(all.slice(-10)));
    } catch (_) {}
  }
  function removePending(clientId) {
    try {
      const all = readPending().filter(p => p.clientId !== clientId);
      localStorage.setItem(PENDING_KEY, JSON.stringify(all));
    } catch (_) {}
  }

  const setExpVisible = (visible) => {
    if (!expDetails) return;
    expDetails.classList.toggle('is-visible', visible);
    expDetails.setAttribute('aria-hidden', String(!visible));
    if ('inert' in expDetails) expDetails.inert = !visible;
    window.dispatchEvent(new Event('heaven:layout'));
    if (expText && !visible) { expText.value = ''; clearError('experience-text'); }
  };
  expRadios.forEach(r => r.addEventListener('change', () => {
    setExpVisible(r.value === 'yes' && r.checked);
    clearError('experience');
  }));
  setExpVisible(!!form?.querySelector('input[name="experience"][value="yes"]')?.checked);

  function clearError(key) {
    document.querySelectorAll(`[data-error-for="${key}"]`).forEach(el => { el.textContent = ''; });
    const inputs = form?.elements[key];
    if (inputs) {
      (inputs.length !== undefined ? Array.from(inputs) : [inputs]).forEach(el => el.classList?.remove('invalid'));
    }
    const byId = document.getElementById(key);
    if (byId) byId.classList.remove('invalid');
    const detail = expDetails?.querySelector('.f-err-detail');
    if (key === 'experience-text' && detail) detail.textContent = '';
  }
  function setError(key, msg) {
    const el = document.querySelector(`[data-error-for="${key}"]`);
    if (el) el.textContent = msg;
    const inputs = form?.elements[key];
    if (inputs) {
      (inputs.length !== undefined ? Array.from(inputs) : [inputs]).forEach(el => el.classList?.add('invalid'));
    }
    const byId = document.getElementById(key);
    if (byId) byId.classList.add('invalid');
  }
  function clearAllErrors() {
    form?.querySelectorAll('.field-error, .f-err-detail').forEach(el => { el.textContent = ''; });
    form?.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
  }

  function validate() {
    clearAllErrors();
    let ok = true;
    const checked = (name) => form.querySelector(`input[name="${name}"]:checked`)?.value || '';
    const checkedList = (name) => Array.from(form.querySelectorAll(`input[name="${name}"]:checked`)).map(el => el.value.trim()).filter(Boolean);
    const name = fld('name').value.trim();
    const number = fld('number').value.trim();
    const age = fld('age').value.trim();
    const email = fld('email').value.trim();
    const city = fld('city').value.trim();
    const availability = fld('availability').value.trim();

    if (!name) { setError('name', 'Please enter your name.'); ok = false; }
    if (!number) { setError('number', 'Please enter your phone number.'); ok = false; }
    else if (!/^[0-9+\-\s()]{7,20}$/.test(number)) { setError('number', 'Please enter a valid phone number.'); ok = false; }
    if (!age) { setError('age', 'Please enter your age.'); ok = false; }
    else if (!/^\d+$/.test(age) || Number(age) < 10 || Number(age) > 100) { setError('age', 'Age must be between 10 and 100.'); ok = false; }
    if (!email) { setError('email', 'Please enter your email.'); ok = false; }
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('email', 'Please enter a valid email address.'); ok = false; }
    if (!city) { setError('city', 'Please tell us your city or area.'); ok = false; }
    if (!availability) { setError('availability', 'Please choose your availability.'); ok = false; }
    if (!checkedList('skills').length) { setError('skills', 'Please choose at least one role.'); ok = false; }
    if (!fld('past').value.trim()) { setError('past', 'Please tell us a little about what you did before.'); ok = false; }
    if (!fld('idea').value.trim()) { setError('idea', 'Please share your idea — big or small.'); ok = false; }
    if (!checked('contactPreference')) { setError('contactPreference', 'Please choose how we should contact you.'); ok = false; }
    if (!checked('experience')) { setError('experience', 'Please select an option.'); ok = false; }
    if (checked('experience') === 'yes' && !expText.value.trim()) {
      let detailErr = expDetails.querySelector('.f-err-detail');
      if (!detailErr) {
        detailErr = document.createElement('small');
        detailErr.className = 'field-error f-err-detail';
        detailErr.dataset.errorFor = 'experience-text';
        expDetails.appendChild(detailErr);
      }
      detailErr.textContent = 'Please tell us about your experience.';
      expText.classList.add('invalid');
      ok = false;
    }
    if (!fld('consent').checked) { setError('consent', 'Please agree before sending.'); ok = false; }
    return ok;
  }

  function buildMore(base) {
    const lines = [];
    if (base.more) lines.push(`About me: ${base.more}`);
    if (base.past) lines.push(`Past: ${base.past}`);
    if (base.talents?.length) lines.push(`Talents: ${base.talents.join(', ')}`);
    if (base.idea) lines.push(`My idea: ${base.idea}`);
    if (base.businessIdea) lines.push(`Business / project to grow: ${base.businessIdea}`);
    if (base.city) lines.push(`City / area: ${base.city}`);
    if (base.availability) lines.push(`Availability: ${base.availability}`);
    if (base.hearAbout) lines.push(`Heard about us: ${base.hearAbout}`);
    if (base.skills?.length) lines.push(`Skills / roles: ${base.skills.join(', ')}`);
    if (base.contactPreference) lines.push(`Preferred contact: ${base.contactPreference}`);
    lines.push('Consent: Yes - HEAVEN may use these details only to contact me about volunteering.');
    return lines.join('\n');
  }

  function payloadFromForm() {
    const checkedValues = (name) => Array.from(form.querySelectorAll(`input[name="${name}"]:checked`)).map(el => el.value.trim()).filter(Boolean);
    const base = {
      clientId: latestPayload?.clientId || uid(),
      name: fld('name').value.trim(),
      number: fld('number').value.trim(),
      age: fld('age').value.trim(),
      email: fld('email').value.trim().toLowerCase(),
      city: fld('city').value.trim(),
      availability: fld('availability').value.trim(),
      hearAbout: fld('hearAbout').value.trim(),
      skills: checkedValues('skills'),
      past: fld('past').value.trim(),
      talents: checkedValues('talents'),
      idea: fld('idea').value.trim(),
      businessIdea: fld('businessIdea').value.trim(),
      contactPreference: form.querySelector('input[name="contactPreference"]:checked')?.value || '',
      experience: form.querySelector('input[name="experience"]:checked')?.value || '',
      experienceDetails: expText.value.trim(),
      more: fld('more').value.trim(),
      consent: fld('consent').checked ? 'yes' : ''
    };
    return { ...base, more: buildMore(base) };
  }

  function showSuccessSent(data) {
    if (successMessage) successMessage.textContent = 'Thank you for reaching out. We read every message with care and will contact you through the method you chose.';
    if (notifyLink) {
      const wa = data?.notify?.whatsappLink || '';
      notifyLink.href = wa || '#';
      notifyLink.hidden = !wa;
    }
    if (retryBtn) retryBtn.hidden = true;
    if (syncNote) syncNote.hidden = true;
    form.hidden = true;
    success.hidden = false;
    window.dispatchEvent(new Event('heaven:layout'));
    success.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function showSuccessPending() {
    if (successMessage) successMessage.textContent = 'Your application is saved on this device, but it was not delivered to the admin. Please try again when the internet connection is back.';
    if (notifyLink) notifyLink.hidden = true;
    if (retryBtn) retryBtn.hidden = false;
    if (syncNote) syncNote.hidden = false;
    form.hidden = true;
    success.hidden = false;
    window.dispatchEvent(new Event('heaven:layout'));
    success.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function deliver(payload) {
    const api = window.HEAVEN_API_URL;
    let data;
    if (api) {
      const res = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'submit', ...payload })
      });
      data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error(data.error || 'Could not submit your application.');
    } else {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not submit your application.');
    }
    return data;
  }

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate()) {
      const firstInvalid = form.querySelector('.invalid, .field-error:not(:empty)');
      (firstInvalid?.classList?.contains('field-error') ? firstInvalid.parentElement || firstInvalid : firstInvalid)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    latestPayload = payloadFromForm();
    const submitBtn = form.querySelector('.btn-submit');
    const submitText = submitBtn?.querySelector('span');
    const original = submitText?.textContent || 'Send my application';
    if (submitBtn) submitBtn.disabled = true;
    if (submitText) submitText.textContent = 'Sending...';
    try {
      const data = await deliver(latestPayload);
      removePending(latestPayload.clientId);
      showSuccessSent(data);
    } catch (err) {
      savePending(latestPayload);
      showSuccessPending();
      showToast(err.message || 'Saved locally. Please try again.');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
      if (submitText) submitText.textContent = original;
    }
  });

  retryBtn?.addEventListener('click', async () => {
    if (!latestPayload) return;
    retryBtn.disabled = true;
    const original = retryBtn.textContent;
    retryBtn.textContent = 'Sending again...';
    try {
      const data = await deliver(latestPayload);
      removePending(latestPayload.clientId);
      showSuccessSent(data);
      showToast('Application delivered to the admin.');
    } catch (err) {
      savePending(latestPayload);
      showToast(err.message || 'Still not delivered. Please try again later.');
    } finally {
      retryBtn.disabled = false;
      retryBtn.textContent = original;
    }
  });

  sendAnother?.addEventListener('click', () => {
    form.reset();
    latestPayload = null;
    setExpVisible(false);
    clearAllErrors();
    if (notifyLink) { notifyLink.hidden = true; notifyLink.href = '#'; }
    if (retryBtn) retryBtn.hidden = true;
    if (syncNote) syncNote.hidden = true;
    success.hidden = true;
    form.hidden = false;
    window.dispatchEvent(new Event('heaven:layout'));
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  form?.querySelectorAll('input, select, textarea').forEach(el => {
    el.addEventListener('input', () => {
      clearError(el.id || el.name);
      el.classList.remove('invalid');
    });
    el.addEventListener('change', () => {
      clearError(el.id || el.name);
      el.classList.remove('invalid');
    });
  });

  const year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
