/**
 * HEAVEN — a small rating prompt for visitors who stay a little while.
 *
 * The prompt appears after 13 seconds of actual visible time on the page.
 * The rating is kept on this device and opened in WhatsApp so the HEAVEN
 * team can read it without any new backend or account.
 */
export function initRating() {
  const layer = document.getElementById('rating-layer');
  const card = document.getElementById('rating-card');
  if (!layer || !card) return;

  const formView = document.getElementById('rating-form-view');
  const thanksView = document.getElementById('rating-thanks');
  const closeBtn = document.getElementById('rating-close');
  const laterBtn = document.getElementById('rating-later');
  const sendBtn = document.getElementById('rating-send');
  const note = document.getElementById('rating-note');
  const counter = document.getElementById('rating-counter');
  const scale = document.getElementById('rating-scale');
  const returning = document.getElementById('rating-returning');
  const stars = Array.from(layer.querySelectorAll('input[name="site-rating"]'));
  const thanksCopy = document.getElementById('rating-thanks-copy');
  const wa = document.getElementById('rating-wa');
  const copyBtn = document.getElementById('rating-copy');
  const copyStatus = document.getElementById('rating-copy-status');
  const thanksClose = document.getElementById('rating-thanks-close');
  const footerRate = document.getElementById('footer-rate');

  const KEY = 'heaven-site-rating-v1';
  const SESSION_KEY = 'heaven-site-rating-shown';
  const SHOW_AFTER = 13000;
  const DISMISS_DAYS = 30;
  const SUPPORT = 'https://wa.me/201223572301';
  const LABELS = {
    1: 'We can do better',
    2: 'Needs a little work',
    3: 'Good',
    4: 'Lovely',
    5: 'Loved it!'
  };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let elapsed = 0;
  let lastTick = performance.now();
  let timer = 0;
  let closeTimer = 0;
  let isOpen = false;
  let lastFocus = null;
  let lastMessage = '';
  let deferred = false;

  const readState = () => {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) { return null; }
  };
  const saveState = (state) => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) {}
  };
  const sessionShown = () => {
    try { return sessionStorage.getItem(SESSION_KEY) === '1'; } catch (_) { return false; }
  };
  const markSession = () => {
    try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (_) {}
  };
  const selected = () => stars.find((radio) => radio.checked)?.value || '';
  const noteValue = () => (note?.value || '').trim();
  const stopTimer = () => {
    if (timer) { clearInterval(timer); timer = 0; }
  };

  function paint() {
    const value = selected();
    if (scale) {
      scale.innerHTML = value
        ? `<strong>${value} / 5</strong> — ${LABELS[value]}`
        : 'Tap a star to rate';
    }
    if (sendBtn) {
      sendBtn.disabled = !value;
      const ratedBefore = readState()?.status === 'rated';
      sendBtn.textContent = value
        ? (ratedBefore ? 'Update my rating' : 'Send my rating')
        : 'Pick a star first';
    }
    if (counter && note) counter.textContent = `${note.value.length} / 280`;
  }

  function resetViews() {
    layer.classList.remove('is-thanks');
    if (formView) formView.hidden = false;
    if (thanksView) thanksView.hidden = true;
    if (copyStatus) copyStatus.textContent = '';
    card.setAttribute('aria-labelledby', 'rating-title');
    card.setAttribute('aria-describedby', 'rating-copy');
  }

  function prefill() {
    const state = readState();
    if (state?.status === 'rated' && state.rating) {
      const input = stars.find((radio) => radio.value === String(state.rating));
      if (input) input.checked = true;
      if (note && state.note && !note.value.trim()) note.value = state.note;
      if (returning) {
        returning.hidden = false;
        returning.textContent = `Welcome back — you rated us ${state.rating} / 5 last time. You can update it below.`;
      }
    } else if (returning) {
      returning.hidden = true;
    }
    paint();
  }

  function bodyLock(on) {
    const root = document.documentElement;
    const gap = Math.max(0, window.innerWidth - root.clientWidth);
    document.body.classList.toggle('rating-open', on);
    root.classList.toggle('rating-open', on);
    if (on) {
      document.body.style.setProperty('--rating-scrollbar', `${gap}px`);
    } else {
      document.body.style.removeProperty('--rating-scrollbar');
    }
  }

  function open(source) {
    if (isOpen) return;
    clearTimeout(closeTimer);
    isOpen = true;
    // Return focus to the control that opened the prompt, not to a heading
    // that the visitor only reached while the prompt was open.
    lastFocus = (source === 'footer' && footerRate) ? footerRate : document.activeElement;
    lastTick = performance.now();
    resetViews();
    prefill();
    markSession();
    layer.hidden = false;
    bodyLock(true);
    window.requestAnimationFrame(() => {
      if (!isOpen) return;
      layer.classList.add('is-open');
      try { card.focus({ preventScroll: true }); } catch (_) { card.focus(); }
    });
    document.addEventListener('keydown', onKeydown);
    if (source === 'auto') layer.dataset.openedBy = 'auto';
    else delete layer.dataset.openedBy;
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    layer.classList.remove('is-open');
    bodyLock(false);
    document.removeEventListener('keydown', onKeydown);

    const state = readState();
    if (state?.status !== 'rated') saveState({ status: 'dismissed', at: Date.now() });

    const finish = () => {
      layer.hidden = true;
      layer.classList.remove('is-thanks');
    };
    clearTimeout(closeTimer);
    if (reduced) finish();
    else closeTimer = setTimeout(finish, 280);

    const restore = lastFocus && !layer.contains(lastFocus) ? lastFocus : footerRate;
    if (restore && typeof restore.focus === 'function') {
      try { restore.focus({ preventScroll: true }); } catch (_) { restore.focus(); }
    }
    lastTick = performance.now();
  }

  function onKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusables = Array.from(card.querySelectorAll(
      'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter((el) => el.getClientRects().length > 0);
    if (!focusables.length) {
      event.preventDefault();
      card.focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const atEdge = document.activeElement === last || document.activeElement === card;
    if (event.shiftKey && (document.activeElement === first || document.activeElement === card)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && atEdge) {
      event.preventDefault();
      first.focus();
    }
  }

  function buildMessage() {
    const value = selected();
    return [
      'HEAVEN website feedback',
      `Rating: ${value} / 5 — ${LABELS[value]}`,
      `What to add next: ${noteValue() || '(no note)'}`,
      `Page: ${location.origin}${location.pathname}`
    ].join('\n');
  }

  const whatsappUrl = (message) => `${SUPPORT}?text=${encodeURIComponent(message)}`;

  function showThanks() {
    layer.classList.add('is-thanks');
    if (formView) formView.hidden = true;
    if (thanksView) thanksView.hidden = false;
    const value = selected();
    if (thanksCopy) {
      thanksCopy.textContent = `You rated us ${value} / 5. WhatsApp is open with your message — press send there and it will reach the HEAVEN team.`;
    }
    if (wa) wa.href = whatsappUrl(lastMessage);
    card.setAttribute('aria-labelledby', 'rating-thanks-title');
    card.removeAttribute('aria-describedby');
    const thanksTitle = document.getElementById('rating-thanks-title');
    window.requestAnimationFrame(() => {
      if (!isOpen) return;
      try { (thanksTitle || thanksClose || card).focus({ preventScroll: true }); } catch (_) {}
    });
  }

  function submit() {
    const value = selected();
    if (!value) return;
    lastMessage = buildMessage();
    saveState({
      status: 'rated',
      rating: Number(value),
      note: noteValue(),
      at: Date.now(),
      sentAt: Date.now()
    });

    // Programmatic click keeps the user gesture, so the WhatsApp tab can open.
    const link = document.createElement('a');
    link.href = whatsappUrl(lastMessage);
    link.target = '_blank';
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();

    showThanks();
  }

  async function copyMessage() {
    const text = lastMessage || buildMessage();
    try {
      await navigator.clipboard.writeText(text);
      if (copyStatus) copyStatus.textContent = 'Copied — you can paste it anywhere.';
    } catch (_) {
      if (copyStatus) copyStatus.textContent = 'Copy did not work. You can still use the WhatsApp button above.';
    }
  }

  function formHasDraft() {
    const form = document.getElementById('volunteer-form');
    if (!form) return false;
    const success = document.getElementById('form-success');
    if (success && !success.hidden) return true;
    return Array.from(form.elements).some((el) => {
      if (el.type === 'checkbox' || el.type === 'radio') return el.checked;
      if (el.tagName === 'SELECT') return Boolean(el.value);
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        return el.type !== 'hidden' && el.value.trim().length > 0;
      }
      return false;
    });
  }

  function shouldAutoOpen() {
    if (isOpen || document.visibilityState !== 'visible') return false;
    if (document.getElementById('site-nav')?.classList.contains('open')) return false;
    // Never interrupt someone who is already filling in the volunteer form.
    if (formHasDraft()) return false;
    const active = document.activeElement;
    if (active && active.matches?.('input, textarea, select, [contenteditable="true"]')) {
      deferred = true;
      return false;
    }
    return true;
  }

  function suppressedBySavedState() {
    const state = readState();
    if (state?.status === 'rated') return true;
    if (state?.status === 'dismissed' && Date.now() - Number(state.at || 0) < DISMISS_DAYS * 86400000) return true;
    return false;
  }

  function tick() {
    const now = performance.now();
    if (document.visibilityState === 'visible') elapsed += now - lastTick;
    lastTick = now;
    if (elapsed < SHOW_AFTER) return;

    if (sessionShown() || suppressedBySavedState()) {
      stopTimer();
      return;
    }
    if (shouldAutoOpen()) {
      stopTimer();
      markSession();
      open('auto');
    } else if (formHasDraft()) {
      // The visitor is busy applying — leave the prompt to the footer link.
      stopTimer();
    }
  }

  // Start the clock after the first paint, so a slow load does not count.
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(() => {
      lastTick = performance.now();
      timer = setInterval(tick, 500);
    }, { timeout: 2000 });
  } else {
    setTimeout(() => {
      lastTick = performance.now();
      timer = setInterval(tick, 500);
    }, 600);
  }

  // If the visitor was typing when the clock finished, ask after they finish.
  document.addEventListener('focusout', () => {
    if (!deferred || isOpen) return;
    deferred = false;
    setTimeout(() => {
      if (elapsed >= SHOW_AFTER && !sessionShown() && !suppressedBySavedState() && shouldAutoOpen()) {
        stopTimer();
        markSession();
        open('auto');
      }
    }, 350);
  });

  // Time in a background tab does not count toward the 13 seconds.
  document.addEventListener('visibilitychange', () => { lastTick = performance.now(); });

  stars.forEach((star) => star.addEventListener('change', paint));
  note?.addEventListener('input', paint);
  sendBtn?.addEventListener('click', submit);
  laterBtn?.addEventListener('click', close);
  thanksClose?.addEventListener('click', close);
  copyBtn?.addEventListener('click', copyMessage);
  closeBtn?.addEventListener('click', close);
  layer.querySelectorAll('[data-rating-close]').forEach((el) => el.addEventListener('click', close));
  footerRate?.addEventListener('click', () => open('footer'));

  paint();
}
