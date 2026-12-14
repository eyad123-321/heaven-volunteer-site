/**
 * HEAVEN — application script (rebuild).
 *
 * Owns: header/nav, scroll progress, public config (events, event mode,
 * editable copy), the five-step volunteer application (draft + retry queue),
 * the spark dialog and wall, the command panel, the action bar and the
 * ambient-motion toggle. Motion engines (hero story, 3D world, ratings,
 * attribute motion) are lazy-loaded progressive enhancements.
 */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const escapeHtml = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

  /* ------------------------------------------------------------ toast */
  const toast = $('toast');
  const showToast = (message) => {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    toast.setAttribute('aria-hidden', 'false');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      toast.classList.remove('show');
      toast.setAttribute('aria-hidden', 'true');
    }, 3400);
  };

  /* ------------------------------------------- header, nav, progress */
  const header = $('site-header');
  const progress = $('#scroll-progress');
  const navLinks = Array.from(document.querySelectorAll('.topnav a'));
  const sections = navLinks
    .map((link) => document.querySelector(link.getAttribute('href')))
    .filter(Boolean);

  let frame = 0;
  const paintChrome = () => {
    frame = 0;
    const y = window.scrollY;
    if (header) header.classList.toggle('scrolled', y > 24);
    if (progress) {
      const height = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.width = (height > 0 ? (y / height) * 100 : 0) + '%';
    }
    if (!sections.length) return;
    const focusY = window.innerHeight * 0.4;
    let activeId = '';
    let best = Infinity;
    sections.forEach((section) => {
      const rect = section.getBoundingClientRect();
      const nearest = Math.min(Math.max(focusY, rect.top), rect.bottom);
      const d = Math.abs(nearest - focusY);
      if (d < best) { best = d; activeId = section.id; }
    });
    navLinks.forEach((link) => {
      const on = link.getAttribute('href') === `#${activeId}`;
      link.classList.toggle('active', on);
      if (on) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  };
  const requestChrome = () => { if (!frame) frame = window.requestAnimationFrame(paintChrome); };
  paintChrome();
  window.addEventListener('scroll', requestChrome, { passive: true });
  window.addEventListener('resize', requestChrome, { passive: true });

  /* mobile menu */
  const menuToggle = $('menu-toggle');
  const siteNav = $('site-nav');
  if (menuToggle && siteNav) {
    const setMenu = (open) => {
      menuToggle.setAttribute('aria-expanded', String(open));
      menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      siteNav.classList.toggle('open', open);
      document.body.classList.toggle('menu-open', open);
    };
    menuToggle.addEventListener('click', () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'));
    siteNav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
    document.addEventListener('click', (e) => {
      if (menuToggle.getAttribute('aria-expanded') !== 'true') return;
      if (siteNav.contains(e.target) || menuToggle.contains(e.target)) return;
      setMenu(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        menuToggle.focus();
      }
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 900 && menuToggle.getAttribute('aria-expanded') === 'true') setMenu(false);
    });
  }

  /* --------------------------------------- lazy progressive engines */
  import('./story-engine.js?v=20261207-a3').then((m) => m.initIntro()).catch(() => {});
  import('./motion.js?v=20261207-a3').then((m) => m.initMotion()).catch(() => {});
  import('./rating-engine.js?v=20261207-a3').then((m) => m.initRating()).catch(() => {});

  const sparkReplay = [];
  import('./heaven-world.js?v=20261207-a3').then((m) => {
    m.initWorld($('hero-world'));
    while (sparkReplay.length) {
      const s = sparkReplay.shift();
      window.HEAVEN_WORLD?.addSpark?.(s.message, s.author);
    }
  }).catch(() => {});

  /* ------------------------------------ public config: events, copy */
  const els = {
    feature: $('events-feature'),
    featureTitle: $('event-feature-title'),
    featureDesc: $('event-feature-description'),
    featureIntro: $('event-feature-intro'),
    featureCta: $('event-interest-cta'),
    grid: $('events-grid'),
    empty: $('events-empty'),
    status: $('events-status'),
    participation: $('event-participation'),
    participationTitle: $('event-participation-title'),
    participationIntro: $('event-participation-intro'),
    details: $('event-details')
  };
  let eventMode = false;
  let formRef = null;

  const readDate = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const parsed = new Date(raw);
    return (!Number.isNaN(parsed.getTime()) && raw.length > 4)
      ? parsed.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
      : raw;
  };
  const safeUrl = (v) => (/^https?:\/\//i.test(String(v || '').trim()) ? String(v).trim() : '');

  const eventCard = (event) => {
    const image = safeUrl(event.imageUrl);
    return `<article class="event-card">
      ${image ? `<img class="event-card-image" src="${escapeHtml(image)}" alt="" loading="lazy" decoding="async">` : ''}
      <span class="event-card-date">${escapeHtml(readDate(event.date) || 'Upcoming')}</span>
      <h3>${escapeHtml(event.title)}</h3>
      ${event.description ? `<p>${escapeHtml(event.description)}</p>` : ''}
      ${event.location ? `<span class="event-card-location">${escapeHtml(event.location)}</span>` : ''}
    </article>`;
  };

  const setEventDetails = (visible) => {
    if (!els.details) return;
    els.details.classList.toggle('is-visible', visible);
    els.details.setAttribute('aria-hidden', String(!visible));
    if ('inert' in els.details) els.details.inert = !visible;
    if (!visible) {
      ['eventResponseDetails', 'eventAvailability'].forEach((name) => {
        const el = formRef?.elements.namedItem(name);
        if (el) { el.value = ''; el.classList.remove('invalid'); }
      });
      const interest = formRef?.elements.namedItem('eventInterest');
      if (interest) interest.value = '';
      clearError('eventResponseDetails');
      clearError('eventAvailability');
    }
  };

  const setEventMode = (mode) => {
    eventMode = !!mode?.enabled;
    if (els.participation) {
      els.participation.hidden = !eventMode;
      els.participation.querySelectorAll('input, select, textarea').forEach((el) => {
        el.disabled = !eventMode;
        if (!eventMode && el.type === 'radio') el.checked = false;
      });
    }
    if (eventMode) {
      if (els.participationTitle) els.participationTitle.textContent = mode.title || 'Hospital Companion Initiative';
      if (els.participationIntro) els.participationIntro.textContent = mode.intro || mode.description || '';
      const yes = formRef?.querySelector('input[name="eventParticipationChoice"][value="yes"]')?.checked;
      setEventDetails(!!yes);
    } else setEventDetails(false);
  };

  const renderEvents = (config) => {
    const mode = config?.eventMode || { enabled: false };
    const events = Array.isArray(config?.events) ? config.events : [];
    setEventMode(mode);
    if (els.feature) {
      els.feature.hidden = !mode.enabled;
      if (mode.enabled) {
        if (els.featureTitle) els.featureTitle.textContent = mode.title || 'Hospital Companion Initiative';
        if (els.featureDesc) els.featureDesc.textContent = mode.description || '';
        if (els.featureIntro) {
          els.featureIntro.textContent = mode.intro || '';
          els.featureIntro.hidden = !mode.intro;
        }
        if (els.featureCta) {
          const title = mode.title || 'Hospital Companion Initiative';
          const eventId = mode.initiativeId || 'initiative';
          els.featureCta.href = `event-interest.html?event=${encodeURIComponent(eventId)}&title=${encodeURIComponent(title)}`;
          els.featureCta.target = '_blank';
          els.featureCta.rel = 'noopener';
        }
      }
    }
    if (els.grid) els.grid.innerHTML = events.map(eventCard).join('');
    if (els.empty) els.empty.hidden = events.length > 0 || mode.enabled;
    if (els.status) {
      els.status.hidden = false;
      els.status.textContent = events.length
        ? `${events.length} published event${events.length === 1 ? '' : 's'}`
        : (mode.enabled ? 'Interest is open for the current initiative.' : 'No published events right now.');
    }
  };

  (async () => {
    const api = window.HEAVEN_API_URL;
    const url = api ? `${api}${api.includes('?') ? '&' : '?'}action=publicConfig` : '/api/public-config';
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error('config unavailable');
      const data = await res.json();
      if (!data || data.ok === false) throw new Error(data?.error || 'config unavailable');
      if (data.content) {
        document.querySelectorAll('[data-content]').forEach((el) => {
          const value = data.content[el.dataset.content];
          if (typeof value === 'string' && value.trim()) el.textContent = value.trim();
        });
      }
      renderEvents(data);
    } catch (_) {
      renderEvents({ eventMode: { enabled: false }, events: [] });
      if (els.status) {
        els.status.hidden = false;
        els.status.textContent = 'Live initiatives are unavailable right now. Please check back soon.';
      }
    }
  })();

  /* -------------------------------------- five-step application form */
  const form = $('volunteer-form');
  formRef = form;
  const success = $('form-success');
  const successMessage = $('success-message');
  const notifyLink = $('notify-whatsapp');
  const retryBtn = $('retry-submit');
  const syncNote = $('sync-note');
  const sendAnother = $('send-another');
  const expDetails = $('experience-details');
  const expText = $('experience-text');
  const steps = form ? Array.from(form.querySelectorAll('.form-step')) : [];
  const indicators = Array.from(document.querySelectorAll('[data-step-indicator]'));
  const stepLabel = $('form-step-label');
  const progressBar = $('form-progress-bar');
  const backBtn = $('step-back');
  const nextBtn = $('step-next');
  const submitBtn = $('step-submit');
  const submitText = submitBtn?.querySelector('span');
  const summary = $('form-summary');
  const stepper = $('form-stepper');
  const stepStatus = document.querySelector('.step-status');
  const applicationCard = document.querySelector('.application-card');
  const draftStatus = $('draft-status');

  const PENDING_KEY = 'heaven-pending-applications';
  const DRAFT_KEY = 'heaven-form-draft-v1';
  let currentStep = 1;
  let maxVisited = 1;
  let latestPayload = null;

  const field = (name) => form?.elements.namedItem(name);
  const checked = (name) => form?.querySelector(`input[name="${name}"]:checked`)?.value || '';
  const checkedList = (name) => Array.from(form?.querySelectorAll(`input[name="${name}"]:checked`) || [])
    .map((el) => el.value.trim()).filter(Boolean);

  /* errors */
  const errorNode = (key) => form?.querySelector(`[data-error-for="${key}"]`);
  const inputsFor = (key) => {
    const byName = form ? Array.from(form.querySelectorAll(`[name="${key}"]`)) : [];
    if (byName.length) return byName;
    const byId = document.getElementById(key);
    return byId ? [byId] : [];
  };
  function setError(key, message) {
    const node = errorNode(key);
    if (node) {
      if (!node.id) node.id = `field-error-${key}`;
      node.textContent = message;
    }
    inputsFor(key).forEach((el) => {
      el.classList.add('invalid');
      el.setAttribute('aria-invalid', 'true');
      if (node) el.setAttribute('aria-describedby', node.id);
    });
  }
  function clearError(key) {
    const node = errorNode(key);
    if (node) node.textContent = '';
    inputsFor(key).forEach((el) => {
      el.classList.remove('invalid');
      el.removeAttribute('aria-invalid');
      if (node && el.getAttribute('aria-describedby') === node.id) el.removeAttribute('aria-describedby');
    });
  }
  const clearAllErrors = () => {
    form?.querySelectorAll('.field-error').forEach((el) => { el.textContent = ''; });
    form?.querySelectorAll('.invalid').forEach((el) => {
      el.classList.remove('invalid');
      el.removeAttribute('aria-invalid');
    });
  };
  form?.querySelectorAll('.field-error').forEach((node) => {
    const key = node.dataset.errorFor;
    if (!node.id && key) node.id = `field-error-${key}`;
    node.setAttribute('aria-live', 'polite');
    node.setAttribute('aria-atomic', 'true');
  });
  const focusFirstError = (scope) => {
    const target = scope?.querySelector('.invalid') || scope?.querySelector('.field-error:not(:empty)');
    if (!target) return;
    const wrap = target.closest('.field, .choice-fieldset, .consent-line') || target;
    wrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const focusable = wrap.querySelector('input, select, textarea, button');
    if (focusable) { try { focusable.focus({ preventScroll: true }); } catch (_) { focusable.focus(); } }
  };

  /* conditional experience field */
  const setExpVisible = (visible) => {
    if (!expDetails) return;
    expDetails.classList.toggle('is-visible', visible);
    expDetails.setAttribute('aria-hidden', String(!visible));
    if ('inert' in expDetails) expDetails.inert = !visible;
    if (!visible && expText) {
      expText.value = '';
      expText.classList.remove('invalid');
      clearError('experience-text');
    }
  };
  form?.querySelectorAll('input[name="experience"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      setExpVisible(radio.value === 'yes' && radio.checked);
      clearError('experience');
    });
  });

  /* pending queue */
  const readPending = () => {
    try { return JSON.parse(localStorage.getItem(PENDING_KEY) || '[]'); } catch (_) { return []; }
  };
  const savePending = (payload) => {
    try {
      const all = readPending().filter((p) => p.clientId !== payload.clientId);
      all.push({ clientId: payload.clientId, payload, savedAt: new Date().toISOString() });
      localStorage.setItem(PENDING_KEY, JSON.stringify(all.slice(-10)));
    } catch (_) {}
  };
  const removePending = (clientId) => {
    try {
      localStorage.setItem(PENDING_KEY, JSON.stringify(readPending().filter((p) => p.clientId !== clientId)));
    } catch (_) {}
  };

  /* draft */
  let draftTimer = 0;
  const draftFields = () => (form ? Array.from(form.elements) : [])
    .filter((el) => el.name && !el.disabled && ['file', 'submit', 'button', 'reset'].indexOf(el.type) === -1);
  const readDraft = () => {
    try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (_) { return null; }
  };
  const writeDraft = () => {
    if (!form) return;
    const data = {};
    draftFields().forEach((el) => {
      const key = (el.type === 'checkbox' || el.type === 'radio') ? `${el.name}::${el.value}` : el.name;
      if (el.type === 'checkbox') data[key] = el.checked;
      else if (el.type === 'radio') { if (el.checked) data[key] = true; }
      else data[key] = el.value;
    });
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ data, at: Date.now() })); } catch (_) {}
    if (draftStatus) {
      draftStatus.hidden = false;
      draftStatus.textContent = 'Draft saved on this device.';
      clearTimeout(writeDraft._t);
      writeDraft._t = setTimeout(() => { if (draftStatus) draftStatus.hidden = true; }, 2600);
    }
  };
  const applyDraft = (draft) => {
    if (!form || !draft?.data) return false;
    let any = false;
    draftFields().forEach((el) => {
      const key = (el.type === 'checkbox' || el.type === 'radio') ? `${el.name}::${el.value}` : el.name;
      if (!(key in draft.data)) return;
      if (el.type === 'checkbox') { el.checked = !!draft.data[key]; any = any || el.checked; }
      else if (el.type === 'radio') { if (draft.data[key]) { el.checked = true; any = true; } }
      else if (draft.data[key]) { el.value = draft.data[key]; any = true; }
    });
    return any;
  };
  const clearDraft = () => {
    try { localStorage.removeItem(DRAFT_KEY); } catch (_) {}
    if (draftStatus) draftStatus.hidden = true;
  };
  form?.addEventListener('input', () => { clearTimeout(draftTimer); draftTimer = setTimeout(writeDraft, 500); });
  form?.addEventListener('change', () => { clearTimeout(draftTimer); draftTimer = setTimeout(writeDraft, 180); });
  const savedDraft = readDraft();
  if (savedDraft?.data && Object.keys(savedDraft.data).length) {
    if (applyDraft(savedDraft)) {
      setExpVisible(!!form?.querySelector('input[name="experience"][value="yes"]')?.checked);
      if (draftStatus) {
        draftStatus.hidden = false;
        draftStatus.textContent = 'Welcome back — we restored the draft saved on this device.';
      }
    }
  }

  /* validation */
  function validateStep(step) {
    if (!form) return true;
    let ok = true;
    if (step === 1) {
      const name = field('name').value.trim();
      const number = field('number').value.trim();
      const age = field('age').value.trim();
      const email = field('email').value.trim();
      const city = field('city').value.trim();
      if (!name) { setError('name', 'Please enter your name.'); ok = false; }
      if (!number) { setError('number', 'Please enter your phone number.'); ok = false; }
      else if (!/^[0-9+\-\s()]{7,20}$/.test(number)) { setError('number', 'Please enter a valid phone number.'); ok = false; }
      if (!age) { setError('age', 'Please enter your age.'); ok = false; }
      else if (!/^\d+$/.test(age) || Number(age) < 10 || Number(age) > 100) { setError('age', 'Age must be between 10 and 100.'); ok = false; }
      if (!email) { setError('email', 'Please enter your email.'); ok = false; }
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('email', 'Please enter a valid email address.'); ok = false; }
      if (!city) { setError('city', 'Please tell us your city or area.'); ok = false; }
    } else if (step === 2) {
      if (!field('availability').value.trim()) { setError('availability', 'Please choose your availability.'); ok = false; }
      if (!checked('contactPreference')) { setError('contactPreference', 'Please choose how we should contact you.'); ok = false; }
    } else if (step === 3) {
      if (!checked('experience')) { setError('experience', 'Please select an option.'); ok = false; }
      if (checked('experience') === 'yes' && !expText.value.trim()) {
        setError('experience-text', 'Please tell us about your experience.');
        ok = false;
      }
      if (!field('past').value.trim()) { setError('past', 'Please tell us a little about what you did before.'); ok = false; }
      if (!checkedList('skills').length) { setError('skills', 'Please choose at least one role.'); ok = false; }
    } else if (step === 4) {
      if (!field('idea').value.trim()) { setError('idea', 'Please share your idea — big or small.'); ok = false; }
    } else if (step === 5) {
      if (!field('consent').checked) { setError('consent', 'Please agree before sending.'); ok = false; }
      if (eventMode) {
        const choice = checked('eventParticipationChoice');
        if (choice === 'yes') {
          if (!field('eventResponseDetails').value.trim()) { setError('eventResponseDetails', 'Please tell us why you would like to participate.'); ok = false; }
          if (!field('eventAvailability').value.trim()) { setError('eventAvailability', 'Please choose your availability for this initiative.'); ok = false; }
        }
      }
    }
    return ok;
  }
  const validateAll = () => {
    for (let step = 1; step <= 5; step += 1) {
      if (validateStep(step)) continue;
      showStep(step);
      focusFirstError(steps.find((el) => Number(el.dataset.step) === step));
      return false;
    }
    return true;
  };

  /* steps */
  const updateStepChrome = () => {
    if (stepLabel) {
      const label = { 1: 'About you', 2: 'Availability & contact', 3: 'Your background', 4: 'Skills & dreams', 5: 'Review & consent' }[currentStep];
      stepLabel.textContent = `Step ${currentStep} of 5 · ${label}`;
    }
    if (progressBar) progressBar.style.width = `${(currentStep / 5) * 100}%`;
    if (backBtn) backBtn.hidden = currentStep === 1;
    if (nextBtn) nextBtn.hidden = currentStep === 5;
    if (submitBtn) submitBtn.hidden = currentStep !== 5;
    indicators.forEach((ind) => {
      const index = Number(ind.dataset.stepIndicator);
      ind.classList.toggle('is-active', index === currentStep);
      ind.classList.toggle('is-complete', index < currentStep);
      if (index === currentStep) ind.setAttribute('aria-current', 'step');
      else ind.removeAttribute('aria-current');
    });
  };
  function showStep(step, options = {}) {
    currentStep = clamp(Number(step) || 1, 1, 5);
    maxVisited = Math.max(maxVisited, currentStep);
    steps.forEach((panel) => {
      const on = Number(panel.dataset.step) === currentStep;
      panel.hidden = !on;
      panel.classList.toggle('is-active', on);
    });
    updateStepChrome();
    if (currentStep === 5) buildSummary();
    if (options.scroll !== false && applicationCard) {
      applicationCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
  nextBtn?.addEventListener('click', () => {
    const scope = steps.find((el) => Number(el.dataset.step) === currentStep);
    if (!validateStep(currentStep)) { focusFirstError(scope); return; }
    showStep(currentStep + 1);
  });
  backBtn?.addEventListener('click', () => showStep(currentStep - 1));
  indicators.forEach((ind) => {
    ind.addEventListener('click', () => {
      const target = Number(ind.dataset.stepIndicator);
      if (target === currentStep) return;
      if (target > maxVisited) { showToast('Please complete the current step first.'); return; }
      showStep(target);
    });
  });
  form?.querySelectorAll('input[name="eventParticipationChoice"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      setEventDetails(radio.value === 'yes' && radio.checked);
      clearError('eventResponseDetails');
      clearError('eventAvailability');
    });
  });

  /* collect + summary */
  const collectValues = () => {
    const base = {
      clientId: latestPayload?.clientId || uid(),
      name: field('name').value.trim(),
      number: field('number').value.trim(),
      age: field('age').value.trim(),
      email: field('email').value.trim().toLowerCase(),
      city: field('city').value.trim(),
      availability: field('availability').value.trim(),
      hearAbout: field('hearAbout').value.trim(),
      skills: checkedList('skills'),
      past: field('past').value.trim(),
      talents: checkedList('talents'),
      idea: field('idea').value.trim(),
      businessIdea: field('businessIdea').value.trim(),
      contactPreference: checked('contactPreference'),
      experience: checked('experience'),
      experienceDetails: expText.value.trim(),
      more: field('more').value.trim(),
      consent: field('consent').checked ? 'yes' : '',
      eventParticipationChoice: '',
      eventInterest: '',
      eventAvailability: '',
      eventResponseDetails: ''
    };
    if (eventMode) {
      base.eventParticipationChoice = checked('eventParticipationChoice');
      if (base.eventParticipationChoice === 'yes') {
        base.eventInterest = field('eventInterest').value.trim();
        base.eventAvailability = field('eventAvailability').value.trim();
        base.eventResponseDetails = field('eventResponseDetails').value.trim();
      }
    }
    return base;
  };
  const buildMore = (b) => {
    const lines = [];
    if (b.more) lines.push(`About me: ${b.more}`);
    if (b.past) lines.push(`Past: ${b.past}`);
    if (b.talents?.length) lines.push(`Talents: ${b.talents.join(', ')}`);
    if (b.idea) lines.push(`My idea: ${b.idea}`);
    if (b.businessIdea) lines.push(`Business / project to grow: ${b.businessIdea}`);
    if (b.city) lines.push(`City / area: ${b.city}`);
    if (b.availability) lines.push(`Availability: ${b.availability}`);
    if (b.hearAbout) lines.push(`Heard about us: ${b.hearAbout}`);
    if (b.skills?.length) lines.push(`Skills / roles: ${b.skills.join(', ')}`);
    if (b.contactPreference) lines.push(`Preferred contact: ${b.contactPreference}`);
    if (b.eventParticipationChoice) {
      lines.push(`Initiative interest: ${b.eventParticipationChoice === 'yes' ? 'Yes' : 'Not right now'}`);
      if (b.eventInterest) lines.push(`Initiative contribution: ${b.eventInterest}`);
      if (b.eventAvailability) lines.push(`Initiative availability: ${b.eventAvailability}`);
      if (b.eventResponseDetails) lines.push(`Initiative note: ${b.eventResponseDetails}`);
    }
    lines.push('Consent: Yes - HEAVEN may use these details only to contact me about volunteering.');
    return lines.join('\n');
  };
  const buildSummary = () => {
    if (!summary) return;
    const data = collectValues();
    const rows = [
      ['Name', data.name], ['Email', data.email], ['Phone', data.number], ['Age', data.age],
      ['City / area', data.city], ['Availability', data.availability], ['Preferred contact', data.contactPreference],
      ['Roles', data.skills.join(', ')],
      ['Experience', data.experience === 'yes' ? `Yes — ${data.experienceDetails}` : (data.experience === 'no' ? 'Not yet' : '')],
      ['Talents', data.talents.join(', ')], ['Your idea', data.idea],
      ['Business / project', data.businessIdea], ['Anything else', data.more]
    ];
    if (eventMode) {
      rows.push(['Initiative', data.eventParticipationChoice === 'yes'
        ? `Interested${data.eventInterest ? ` — ${data.eventInterest}` : ''}${data.eventAvailability ? ` · ${data.eventAvailability}` : ''}`
        : (data.eventParticipationChoice === 'no' ? 'Not right now' : 'No answer yet')]);
    }
    summary.innerHTML = rows
      .filter(([, value]) => value)
      .map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`)
      .join('');
  };
  form?.querySelector('[data-edit-step]')?.addEventListener('click', (e) => {
    showStep(Number(e.currentTarget.dataset.editStep) || 1);
  });

  /* delivery */
  async function deliver(payload) {
    const api = window.HEAVEN_API_URL;
    if (api) {
      const res = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'submit', ...payload })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error(data.error || 'Could not submit your application.');
      return data;
    }
    const res = await fetch('/api/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not submit your application.');
    return data;
  }
  const hideFormChrome = (hidden) => {
    if (stepper) stepper.hidden = hidden;
    if (stepStatus) stepStatus.hidden = hidden;
  };
  const showSuccessSent = (data) => {
    if (successMessage) successMessage.textContent = 'Thank you for reaching out. We read every message with care and will contact you through the method you chose.';
    if (notifyLink) {
      const wa = data?.notify?.whatsappLink || '';
      notifyLink.href = wa || '#';
      notifyLink.hidden = !wa;
    }
    if (retryBtn) retryBtn.hidden = true;
    if (syncNote) syncNote.hidden = true;
    hideFormChrome(true);
    clearDraft();
    if (form) form.hidden = true;
    if (success) success.hidden = false;
    success?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  const showSuccessPending = () => {
    if (successMessage) successMessage.textContent = 'Your application is saved on this device, but it was not delivered to the admin. Please try again when the internet connection is back.';
    if (notifyLink) notifyLink.hidden = true;
    if (retryBtn) retryBtn.hidden = false;
    if (syncNote) syncNote.hidden = false;
    hideFormChrome(true);
    clearDraft();
    if (form) form.hidden = true;
    if (success) success.hidden = false;
    success?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!validateAll()) return;
    latestPayload = { ...collectValues(), more: buildMore(collectValues()) };
    const original = submitText?.textContent || 'Send my application';
    if (submitBtn) submitBtn.disabled = true;
    if (submitText) submitText.textContent = 'Sending…';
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
    retryBtn.textContent = 'Sending again…';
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
    clearDraft();
    latestPayload = null;
    currentStep = 1;
    maxVisited = 1;
    setExpVisible(false);
    setEventDetails(false);
    clearAllErrors();
    if (notifyLink) { notifyLink.hidden = true; notifyLink.href = '#'; }
    if (retryBtn) retryBtn.hidden = true;
    if (syncNote) syncNote.hidden = true;
    if (success) success.hidden = true;
    if (form) form.hidden = false;
    hideFormChrome(false);
    showStep(1, { scroll: false });
    form?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  form?.querySelectorAll('input, select, textarea').forEach((el) => {
    const clear = () => {
      clearError(el.id || el.name);
      el.classList.remove('invalid');
    };
    el.addEventListener('input', clear);
    el.addEventListener('change', clear);
  });

  /* --------------------------------------------- action bar + toggle */
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const actionBar = $('action-bar');
  const joinSection = $('join');
  let joinInView = false;
  if (joinSection && 'IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      joinInView = entries.some((entry) => entry.isIntersecting);
      revealActionBar();
    }, { threshold: 0.01 }).observe(joinSection);
  }
  const revealActionBar = () => {
    if (!actionBar) return;
    const joinVisible = joinInView
      || (joinSection && joinSection.getBoundingClientRect().top < window.innerHeight
        && joinSection.getBoundingClientRect().bottom > 0);
    actionBar.classList.toggle('is-visible', window.scrollY > 90 && !joinVisible && !siteNav?.classList.contains('open'));
  };
  revealActionBar();
  window.addEventListener('scroll', revealActionBar, { passive: true });

  const heroMotionToggle = $('hero-motion-toggle');
  if (heroMotionToggle && !prefersReduced) {
    heroMotionToggle.hidden = false;
    const motionLabel = heroMotionToggle.querySelector('[data-motion-label]');
    heroMotionToggle.addEventListener('click', () => {
      const paused = heroMotionToggle.getAttribute('aria-pressed') !== 'true';
      heroMotionToggle.setAttribute('aria-pressed', String(paused));
      heroMotionToggle.setAttribute('aria-label', `${paused ? 'Resume' : 'Pause'} ambient motion`);
      if (motionLabel) motionLabel.textContent = paused ? 'Resume' : 'Pause';
      const icon = heroMotionToggle.querySelector('.action-ico');
      if (icon) icon.textContent = paused ? '▶' : 'II';
      const heroStage = $('hero-stage');
      if (heroStage) heroStage.dataset.motionPaused = String(paused);
      if (paused) document.body.dataset.ambientMotionPaused = 'true';
      else delete document.body.dataset.ambientMotionPaused;
    });
  }
  document.querySelector('[data-action="top"]')?.addEventListener('click', (event) => {
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  });
  $('action-rate')?.addEventListener('click', () => document.getElementById('footer-rate')?.click());

  /* --------------------------------------------------- command panel */
  const commandLayer = $('command-layer');
  const commandPanel = $('command-panel');
  const commandOpen = $('command-open');
  const commandSearch = $('command-search');
  const commandItems = commandLayer ? Array.from(commandLayer.querySelectorAll('[data-command-item]')) : [];
  let commandLastFocus = null;
  let commandCloseTimer = 0;

  const visibleCommandItems = () => commandItems.filter((item) => !item.hidden);
  const filterCommands = (query) => {
    const q = String(query || '').trim().toLowerCase();
    commandItems.forEach((item) => {
      item.hidden = q ? item.textContent.toLowerCase().indexOf(q) === -1 : false;
    });
  };
  const commandFocusables = () => Array.from(commandPanel?.querySelectorAll(
    'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  ) || []).filter((el) => !el.closest('[hidden]') && el.getClientRects().length > 0);

  function onCommandKeydown(event) {
    if (event.key === 'Escape') { event.preventDefault(); closeCommand(); return; }
    if (event.key === 'Tab') {
      const focusables = commandFocusables();
      if (!focusables.length) { event.preventDefault(); commandPanel?.focus(); return; }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === commandPanel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const items = visibleCommandItems();
      if (!items.length) return;
      event.preventDefault();
      const index = items.indexOf(document.activeElement);
      const next = event.key === 'ArrowDown'
        ? (index + 1) % items.length
        : (index - 1 + items.length) % items.length;
      items[next].focus();
      items[next].scrollIntoView({ block: 'nearest' });
    }
  }
  function openCommand() {
    if (!commandLayer || !commandPanel) return;
    clearTimeout(commandCloseTimer);
    commandLastFocus = document.activeElement;
    commandLayer.hidden = false;
    commandLayer.setAttribute('aria-hidden', 'false');
    commandOpen?.setAttribute('aria-expanded', 'true');
    document.body.classList.add('command-open');
    document.addEventListener('keydown', onCommandKeydown);
    window.requestAnimationFrame(() => {
      if (commandLayer.hidden) return;
      commandLayer.classList.add('is-open');
      if (commandSearch) {
        commandSearch.value = '';
        filterCommands('');
        try { commandSearch.focus({ preventScroll: true }); } catch (_) { commandSearch.focus(); }
      }
    });
  }
  function closeCommand(restoreFocus = true) {
    if (!commandLayer) return;
    commandLayer.classList.remove('is-open');
    commandLayer.setAttribute('aria-hidden', 'true');
    commandOpen?.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('command-open');
    document.removeEventListener('keydown', onCommandKeydown);
    commandCloseTimer = setTimeout(() => { commandLayer.hidden = true; }, 300);
    if (!restoreFocus) return;
    const restore = commandLastFocus && !commandLayer.contains(commandLastFocus) ? commandLastFocus : commandOpen;
    if (restore?.focus) { try { restore.focus({ preventScroll: true }); } catch (_) { restore.focus(); } }
  }
  commandOpen?.addEventListener('click', openCommand);
  commandLayer?.querySelectorAll('[data-command-close]').forEach((el) => el.addEventListener('click', () => closeCommand()));
  commandSearch?.addEventListener('input', () => filterCommands(commandSearch.value));
  commandItems.forEach((item) => {
    item.addEventListener('click', () => {
      if (item.hasAttribute('data-command-rate')) {
        closeCommand(false);
        setTimeout(() => document.getElementById('footer-rate')?.click(), 140);
      } else closeCommand(false);
    });
  });
  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && String(event.key).toLowerCase() === 'k') {
      event.preventDefault();
      if (commandLayer && !commandLayer.hidden) closeCommand();
      else openCommand();
    }
  });

  /* ------------------------------------------- spark dialog + wall */
  const sparkLayer = $('spark-layer');
  const sparkSend = $('spark-send');
  const sparkMessage = $('spark-message');
  const sparkName = $('spark-name');
  const sparkCounter = $('spark-counter');
  const sparkError = $('spark-error');
  const sparkLocalNote = $('spark-local-note');
  const sparkWall = $('spark-wall');
  const sparkList = $('spark-list');
  const sparkWallNote = $('spark-wall-note');
  const SPARKS_LS = 'heaven-sparks-v1';
  const SPARK_LOCAL_SS = 'heaven-local-spark-v1';
  const SPARK_CLIENT_LS = 'heaven-client-id-v1';
  let sparkLastFocus = null;

  class SparkServerError extends Error {
    constructor(message, status) {
      super(message);
      this.name = 'SparkServerError';
      this.status = status;
    }
  }
  const sparkApi = () => {
    const api = window.HEAVEN_API_URL;
    return api ? { base: api, appsScript: true } : { base: '/api/sparks', appsScript: false };
  };
  const sparkClientId = () => {
    try {
      let id = localStorage.getItem(SPARK_CLIENT_LS);
      if (!id) {
        id = (crypto.randomUUID && crypto.randomUUID()) || `c-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        localStorage.setItem(SPARK_CLIENT_LS, id);
      }
      return id;
    } catch (_) { return 'anonymous'; }
  };
  const readLocalSparks = (storage, key) => {
    try {
      const list = JSON.parse(storage.getItem(key) || '[]');
      return Array.isArray(list) ? list : [];
    } catch (_) { return []; }
  };
  const renderSparks = (sparks) => {
    if (!sparkWall || !sparkList) return;
    if (!sparks.length) { sparkWall.hidden = true; return; }
    sparkList.innerHTML = sparks.slice(0, 5).map(() => (
      '<li class="spark-wall-item"><blockquote></blockquote><p class="spark-wall-author"></p></li>'
    )).join('');
    const items = sparkList.querySelectorAll('.spark-wall-item');
    sparks.slice(0, 5).forEach((spark, i) => {
      const item = items[i];
      if (!item) return;
      item.querySelector('blockquote').textContent = `“${String(spark.message || '').slice(0, 140)}”`;
      item.querySelector('.spark-wall-author').textContent = spark.author
        ? `— ${String(spark.author).slice(0, 40)}`
        : '— Anonymous';
    });
    if (items[0]) items[0].classList.add('spark-new');
    sparkWall.hidden = false;
  };
  const loadSparks = async () => {
    if (!sparkWall || !sparkList) return;
    const { base, appsScript } = sparkApi();
    const url = appsScript
      ? `${base}${base.includes('?') ? '&' : '?'}action=sparks&limit=5`
      : `${base}?limit=5`;
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error('sparks unavailable');
      const data = await res.json().catch(() => ({}));
      if (data && data.ok !== false && Array.isArray(data.sparks) && data.sparks.length) {
        renderSparks(data.sparks);
        if (sparkWallNote) sparkWallNote.hidden = true;
        try { localStorage.setItem(SPARKS_LS, JSON.stringify(data.sparks.slice(0, 5))); } catch (_) {}
      } else renderSparks([]);
    } catch (_) {
      const cached = readLocalSparks(localStorage, SPARKS_LS);
      if (cached.length) renderSparks(cached);
      else if (sparkWall) sparkWall.hidden = true;
    }
  };
  const setSparkError = (message) => {
    if (!sparkError) return;
    const wrap = sparkMessage?.closest('.spark-field');
    if (message) {
      sparkError.textContent = message;
      sparkError.hidden = false;
      if (wrap) {
        wrap.classList.add('is-error', 'is-shaking');
        clearTimeout(setSparkError._t);
        setSparkError._t = setTimeout(() => wrap.classList.remove('is-shaking'), 320);
      }
    } else {
      sparkError.hidden = true;
      if (wrap) wrap.classList.remove('is-error', 'is-shaking');
    }
  };
  const updateSparkCounter = () => {
    if (sparkCounter && sparkMessage) sparkCounter.textContent = `${sparkMessage.value.length} / 140`;
  };
  const openSpark = () => {
    if (!sparkLayer) return;
    sparkLastFocus = document.activeElement;
    sparkLayer.hidden = false;
    sparkLayer.inert = false;
    sparkLayer.setAttribute('aria-hidden', 'false');
    document.body.classList.add('spark-open');
    setSparkError('');
    if (sparkLocalNote) sparkLocalNote.hidden = true;
    updateSparkCounter();
    setTimeout(() => sparkMessage?.focus(), 30);
  };
  const closeSpark = () => {
    if (!sparkLayer || sparkLayer.hidden) return;
    sparkLayer.hidden = true;
    sparkLayer.inert = true;
    sparkLayer.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('spark-open');
    if (sparkLastFocus && document.contains(sparkLastFocus)) sparkLastFocus.focus();
  };
  const submitSpark = async () => {
    if (!sparkMessage || !sparkSend) return;
    const message = sparkMessage.value.trim().slice(0, 140);
    const author = (sparkName?.value || '').trim().slice(0, 40);
    if (message.length < 3) {
      setSparkError('Sparks need at least 3 characters — one short sentence is perfect.');
      sparkMessage.focus();
      return;
    }
    setSparkError('');
    sparkSend.disabled = true;
    const original = sparkSend.textContent;
    sparkSend.textContent = 'Sending…';
    const { base, appsScript } = sparkApi();
    let serverAnswered = false;
    try {
      const payload = { message, author: author || undefined, clientId: sparkClientId() };
      const res = await fetch(base, appsScript ? {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'spark', ...payload })
      } : {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        serverAnswered = true;
        const errors = data && data.errors ? Object.values(data.errors).join(' ') : '';
        const detail = errors || data.error
          || (res.status === 429 ? 'Too many sparks right now — please try again in a little while.'
            : 'The team could not accept this spark. Please check it and try again.');
        throw new SparkServerError(detail, res.status);
      }
      sparkMessage.value = '';
      if (sparkName) sparkName.value = '';
      closeSpark();
      showToast('Thank you — your spark joined the constellation.');
      if (window.HEAVEN_WORLD?.addSpark) window.HEAVEN_WORLD.addSpark(message, author);
      else sparkReplay.push({ message, author });
      loadSparks();
    } catch (err) {
      if (err instanceof SparkServerError || serverAnswered) {
        setSparkError(err.message || 'The team could not accept this spark right now.');
      } else {
        try {
          const pending = readLocalSparks(sessionStorage, SPARK_LOCAL_SS);
          pending.push({ message, author, createdAt: new Date().toISOString() });
          sessionStorage.setItem(SPARK_LOCAL_SS, JSON.stringify(pending.slice(-5)));
          if (sparkLocalNote) sparkLocalNote.hidden = false;
          setSparkError('You seem to be offline — the spark is saved for this visit. Try sending it again.');
        } catch (_) {
          setSparkError('Could not send your spark. Please try again later.');
        }
      }
    } finally {
      sparkSend.disabled = false;
      sparkSend.textContent = original;
    }
  };
  $('spark-open')?.addEventListener('click', openSpark);
  $('spark-cancel')?.addEventListener('click', closeSpark);
  sparkSend?.addEventListener('click', submitSpark);
  sparkMessage?.addEventListener('input', () => { updateSparkCounter(); setSparkError(''); });
  sparkLayer?.addEventListener('click', (event) => { if (event.target === sparkLayer) closeSpark(); });
  sparkLayer?.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.stopPropagation(); closeSpark(); }
    if (event.key === 'Tab') {
      const focusable = Array.from(sparkLayer.querySelectorAll('button, textarea, input')).filter((el) => !el.disabled);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });
  const localPending = readLocalSparks(sessionStorage, SPARK_LOCAL_SS);
  if (localPending.length) {
    if (sparkWallNote) sparkWallNote.hidden = false;
    localPending.forEach((spark) => {
      if (window.HEAVEN_WORLD?.addSpark) window.HEAVEN_WORLD.addSpark(spark.message, spark.author);
      else sparkReplay.push(spark);
    });
  }
  loadSparks();

  const year = $('year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
