(() => {
  'use strict';

  const header = document.getElementById('site-header');
  const progress = document.getElementById('scroll-progress');
  const onScroll = () => {
    const y = window.scrollY;
    if (header) header.classList.toggle('scrolled', y > 20);
    if (progress) {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.width = (h > 0 ? (y / h) * 100 : 0) + '%';
    }
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // Mobile menu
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
  }

  // Reveal on scroll
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    reveals.forEach(el => io.observe(el));
  } else {
    reveals.forEach(el => el.classList.add('visible'));
  }

  // Counter animation
  const counters = document.querySelectorAll('.counter[data-target]');
  if (counters.length && 'IntersectionObserver' in window) {
    const counterIo = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const target = Number(el.dataset.target || 0);
        const duration = 1400;
        const start = performance.now();
        const tick = (now) => {
          const p = Math.min((now - start) / duration, 1);
          const eased = 1 - Math.pow(1 - p, 3);
          el.textContent = String(Math.round(target * eased));
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        counterIo.unobserve(el);
      });
    }, { threshold: 0.5 });
    counters.forEach(c => counterIo.observe(c));
  }

  // Active nav link
  const sections = [...document.querySelectorAll('section[id]')];
  const navLinks = [...document.querySelectorAll('.site-nav a[href^="#"]')];
  if (sections.length && navLinks.length) {
    const setActive = () => {
      let current = '';
      const offset = 120;
      sections.forEach(s => { if (window.scrollY >= s.offsetTop - offset) current = s.id; });
      navLinks.forEach(a => {
        const active = a.getAttribute('href') === '#' + current;
        a.style.color = active && !a.classList.contains('nav-cta') ? 'var(--primary-deep)' : '';
        a.style.background = active && !a.classList.contains('nav-cta') ? 'rgba(69,175,224,.08)' : '';
      });
    };
    window.addEventListener('scroll', setActive, { passive: true });
    setActive();
  }

  // Form
  const form = document.getElementById('volunteer-form');
  const success = document.getElementById('form-success');
  const sendAnother = document.getElementById('send-another');
  const expDetails = document.getElementById('experience-details');
  const expText = document.getElementById('experience-text');
  const expRadios = document.querySelectorAll('input[name="experience"]');

  const setExpVisible = (visible) => {
    if (!expDetails) return;
    expDetails.classList.toggle('is-visible', visible);
    expDetails.setAttribute('aria-hidden', String(!visible));
    if (expText) {
      expText.required = visible;
      if (!visible) { expText.value = ''; clearError('experience-text'); }
    }
  };
  expRadios.forEach(r => r.addEventListener('change', () => {
    setExpVisible(r.value === 'yes' && r.checked);
    clearError('experience');
  }));

  function clearError(key) {
    const el = document.querySelector(`[data-error-for="${key}"]`);
    if (el) el.textContent = '';
    const input = document.getElementById(key);
    if (input) input.classList.remove('invalid');
  }
  function setError(key, msg) {
    const el = document.querySelector(`[data-error-for="${key}"]`);
    if (el) el.textContent = msg;
    const input = document.getElementById(key);
    if (input) input.classList.add('invalid');
  }
  function clearAllErrors() {
    document.querySelectorAll('.field-error').forEach(el => el.textContent = '');
    form?.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
  }

  function validate() {
    clearAllErrors();
    let ok = true;
    const name = form.name.value.trim();
    const number = form.number.value.trim();
    const age = form.age.value.trim();
    const email = form.email.value.trim();
    const experience = form.querySelector('input[name="experience"]:checked');

    if (!name) { setError('name', 'Please enter your name.'); ok = false; }
    if (!number) { setError('number', 'Please enter your phone number.'); ok = false; }
    else if (!/^[0-9+\-\s()]{7,20}$/.test(number)) { setError('number', 'Please enter a valid phone number.'); ok = false; }
    if (!age) { setError('age', 'Please enter your age.'); ok = false; }
    else if (Number(age) < 10 || Number(age) > 100) { setError('age', 'Please enter an age between 10 and 100.'); ok = false; }
    if (!email) { setError('email', 'Please enter your email.'); ok = false; }
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('email', 'Please enter a valid email address.'); ok = false; }
    if (!experience) { setError('experience', 'Please choose an option.'); ok = false; }
    if (experience && experience.value === 'yes' && !expText.value.trim()) {
      let detailErr = expDetails.querySelector('.field-error-detail');
      if (!detailErr) { detailErr = document.createElement('small'); detailErr.className = 'field-error field-error-detail'; expDetails.appendChild(detailErr); }
      detailErr.textContent = 'Please tell us a bit about your experience.';
      expText.classList.add('invalid');
      ok = false;
    } else {
      const detailErr = expDetails?.querySelector('.field-error-detail');
      if (detailErr) detailErr.textContent = '';
    }
    return ok;
  }

  form?.querySelectorAll('input, textarea').forEach(el => {
    el.addEventListener('input', () => {
      const key = el.id || el.name;
      clearError(key);
      el.classList.remove('invalid');
      if (el === expText) { const d = expDetails?.querySelector('.field-error-detail'); if (d) d.textContent = ''; }
    });
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate()) {
      const firstInvalid = form.querySelector('.invalid');
      (firstInvalid || form.querySelector('.field-error:not(:empty)'))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const payload = {
      name: form.name.value.trim(),
      number: form.number.value.trim(),
      age: form.age.value.trim(),
      email: form.email.value.trim(),
      experience: form.querySelector('input[name="experience"]:checked')?.value,
      experienceDetails: expText.value.trim(),
      more: form.more.value.trim()
    };

    const submitBtn = form.querySelector('.btn-submit');
    const submitText = submitBtn?.querySelector('span');
    const originalText = submitText?.textContent || 'Send My Message';
    if (submitBtn) submitBtn.disabled = true;
    if (submitText) submitText.textContent = 'Sending...';

    try {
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
      try {
        const key = 'heaven-volunteers';
        const prev = JSON.parse(localStorage.getItem(key) || '[]');
        prev.push({ ...payload, submittedAt: new Date().toISOString(), serverId: data.application?.id });
        localStorage.setItem(key, JSON.stringify(prev));
      } catch (_) {}
      form.hidden = true;
      success.hidden = false;
      success.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (err) {
      try {
        const key = 'heaven-volunteers';
        const prev = JSON.parse(localStorage.getItem(key) || '[]');
        prev.push({ ...payload, submittedAt: new Date().toISOString(), pendingSync: true });
        localStorage.setItem(key, JSON.stringify(prev));
        showToast('Server unavailable. Saved locally on this device.');
        form.hidden = true;
        success.hidden = false;
      } catch (_) {
        showToast(err.message || 'Something went wrong. Please try again.');
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
      if (submitText) submitText.textContent = originalText;
    }
  });

  sendAnother?.addEventListener('click', () => {
    form.reset();
    setExpVisible(false);
    clearAllErrors();
    success.hidden = true;
    form.hidden = false;
  });

  // Share
  const copyBtn = document.getElementById('copy-link-btn');
  const copyText = document.getElementById('copy-link-text');
  const copyFeedback = document.getElementById('copy-feedback');
  const shareUrlEl = document.getElementById('site-share-url');
  const nativeShareBtn = document.getElementById('native-share-btn');
  const toast = document.getElementById('toast');

  const showToast = (msg) => {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    toast.setAttribute('aria-hidden', 'false');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => { toast.classList.remove('show'); toast.setAttribute('aria-hidden', 'true'); }, 2600);
  };

  const siteUrl = new URL(window.location.origin + window.location.pathname);
  siteUrl.hash = '';
  siteUrl.search = '';
  const shareUrl = siteUrl.toString();
  if (shareUrlEl) {
    shareUrlEl.href = shareUrl;
    shareUrlEl.textContent = shareUrl.replace(/^https?:\/\//, '');
  }

  async function copySiteLink() {
    const shareText = `Join HEAVEN and help us bring smiles to those who need it most! ${shareUrl}`;
    try {
      await navigator.clipboard.writeText(shareText);
      if (copyFeedback) copyFeedback.textContent = 'Link copied! Send it to a friend with a smile.';
      if (copyText) copyText.textContent = 'Copied!';
      showToast('Link copied! Send it with a smile.');
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = shareText; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); if (copyFeedback) copyFeedback.textContent = 'Link copied! Send it to a friend with a smile.'; showToast('Link copied!'); }
      catch (err) { if (copyFeedback) copyFeedback.textContent = 'Could not copy automatically. Please copy the link above.'; }
      document.body.removeChild(ta);
    }
    setTimeout(() => { if (copyText) copyText.textContent = 'Copy HEAVEN link'; if (copyFeedback) copyFeedback.textContent = ''; }, 2800);
  }
  copyBtn?.addEventListener('click', copySiteLink);

  if (nativeShareBtn && navigator.share) {
    nativeShareBtn.hidden = false;
    nativeShareBtn.addEventListener('click', async () => {
      try { await navigator.share({ title: 'HEAVEN Volunteers', text: 'Join HEAVEN and help us bring smiles to those who need it most!', url: shareUrl }); } catch (_) {}
    });
  }

  const footerCopy = document.getElementById('footer-copy-link');
  footerCopy?.addEventListener('click', copySiteLink);

  const year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
})();