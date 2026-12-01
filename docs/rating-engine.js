/**
 * HEAVEN — a small rating prompt for visitors who stay a little while.
 *
 * The prompt appears after 13 seconds of actual visible time on the page.
 * Stars and the optional idea go straight to the Apps Script backend, which
 * stores them in the Ratings tab shown in the admin panel. No WhatsApp step.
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
  const thanksCopy = document.getElementById('rating-thanks-copy');
  const thanksStars = document.getElementById('rating-thanks-stars');
  const thanksClose = document.getElementById('rating-thanks-close');
  const footerRate = document.getElementById('footer-rate');

  const API = window.HEAVEN_API_URL || '';
  const KEY = 'heaven-site-rating-v1';
  const SESSION_KEY = 'heaven-site-rating-shown';
  const SHOW_AFTER = 13000;
  const DISMISS_DAYS = 30;
  const RETRY_MS = 30000;
  const LABELS = {
    1: 'We can do better',
    2: 'Needs a little work',
    3: 'Good',
    4: 'Lovely',
    5: 'Loved it!'
  };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const stars = Array.from(layer.querySelectorAll('input[name="site-rating"]'));
  let elapsed = 0;
  let lastTick = performance.now();
  let timer = 0;
  let retryTimer = 0;
  let closeTimer = 0;
  let isOpen = false;
  let sending = false;
  let lastFocus = null;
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
  const newClientId = () => {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  };
  const clientId = () => readState()?.clientId || newClientId();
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

  function animateSelection(value) {
    if (reduced || !value) return;
    stars.forEach((star) => {
      const label = star.nextElementSibling;
      if (!label) return;
      label.classList.remove('star-pop');
      if (Number(star.value) <= Number(value)) {
        label.style.setProperty('--i', String(Number(star.value) - 1));
        void label.offsetWidth;
        label.classList.add('star-pop');
      }
    });
  }

  function renderThanksStars(value) {
    if (!thanksStars) return;
    thanksStars.innerHTML = [1, 2, 3, 4, 5].map((n) => {
      const filled = n <= Number(value);
      return `<span class="${filled ? 'is-filled' : ''}" style="--i:${n - 1}">${filled ? '★' : '☆'}</span>`;
    }).join('');
  }

  function thanksMessage(saved) {
    const value = selected();
    const label = `${value} star${value === '1' ? '' : 's'}${noteValue() ? ' and idea' : ''}`;
    return saved
      ? `Your ${label} are saved — our team can see them now.`
      : `Your ${label} are saved on this device. We'll send them as soon as the connection is back.`;
  }

  function resetViews() {
    layer.classList.remove('is-thanks');
    if (formView) formView.hidden = false;
    if (thanksView) thanksView.hidden = true;
    card.setAttribute('aria-labelledby', 'rating-title');
    card.setAttribute('aria-describedby', 'rating-copy');
  }

  function prefill() {
    const state = readState();
    const defaultStar = stars.find((radio) => radio.value === '5');
    if (state?.status === 'rated' && state.rating) {
      const input = stars.find((radio) => radio.value === String(state.rating));
      if (input) input.checked = true;
      else if (defaultStar) defaultStar.checked = true;
      if (note && state.note && !note.value.trim()) note.value = state.note;
      if (returning) {
        returning.hidden = false;
        returning.textContent = `Welcome back — you rated us ${state.rating} / 5 last time. You can update it below.`;
      }
    } else {
      // Five stars is the friendly starting point until the visitor changes it.
      if (defaultStar) defaultStar.checked = true;
      if (returning) returning.hidden = true;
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

  function showThanks(saved) {
    layer.classList.add('is-thanks');
    if (formView) formView.hidden = true;
    if (thanksView) thanksView.hidden = false;
    if (thanksCopy) thanksCopy.textContent = thanksMessage(saved);
    renderThanksStars(selected());
    card.setAttribute('aria-labelledby', 'rating-thanks-title');
    card.removeAttribute('aria-describedby');
    const thanksTitle = document.getElementById('rating-thanks-title');
    window.requestAnimationFrame(() => {
      if (!isOpen) return;
      try { (thanksTitle || thanksClose || card).focus({ preventScroll: true }); } catch (_) {}
    });
  }

  function updateThanks(saved) {
    if (!isOpen || !layer.classList.contains('is-thanks')) return;
    if (thanksCopy) thanksCopy.textContent = thanksMessage(saved);
  }

  function stopRetry() {
    if (retryTimer) { clearInterval(retryTimer); retryTimer = 0; }
  }

  function startRetry() {
    if (!API || retryTimer) return;
    retryTimer = setInterval(() => {
      const state = readState();
      if (state?.status !== 'rated' || state.synced) { stopRetry(); return; }
      sendRating(state);
    }, RETRY_MS);
  }

  async function sendRating(snapshot) {
    if (!API || sending || !snapshot || snapshot.status !== 'rated') return false;
    sending = true;
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'rating',
          clientId: snapshot.clientId,
          rating: Number(snapshot.rating),
          note: snapshot.note || '',
          page: snapshot.page || `${location.origin}${location.pathname}`
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error(data.error || 'Could not save');
      const current = readState();
      // Only mark this exact submission as synced; a newer rating keeps waiting.
      if (current && current.at === snapshot.at && current.clientId === snapshot.clientId) {
        saveState({ ...current, synced: true, sentAt: Date.now() });
      }
      stopRetry();
      updateThanks(true);
      return true;
    } catch (_) {
      updateThanks(false);
      startRetry();
      return false;
    } finally {
      sending = false;
    }
  }

  async function submit() {
    const value = selected();
    if (!value) return;
    const snapshot = {
      status: 'rated',
      rating: Number(value),
      note: noteValue(),
      clientId: clientId(),
      at: Date.now(),
      page: `${location.origin}${location.pathname}`,
      synced: false
    };
    saveState(snapshot);
    if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = 'Saving…'; }
    showThanks(false);
    await sendRating(snapshot);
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

  stars.forEach((star) => star.addEventListener('change', () => {
    paint();
    animateSelection(star.value);
  }));
  note?.addEventListener('input', paint);
  sendBtn?.addEventListener('click', submit);
  laterBtn?.addEventListener('click', close);
  thanksClose?.addEventListener('click', close);
  closeBtn?.addEventListener('click', close);
  layer.querySelectorAll('[data-rating-close]').forEach((el) => el.addEventListener('click', close));
  footerRate?.addEventListener('click', () => open('footer'));

  // A rating saved while offline is delivered as soon as the site is back.
  window.addEventListener('online', () => {
    const state = readState();
    if (state?.status === 'rated' && !state.synced) sendRating(state);
  });

  const pending = readState();
  if (pending?.status === 'rated' && !pending.synced) {
    setTimeout(() => sendRating(pending), 800);
  }

  paint();
}
