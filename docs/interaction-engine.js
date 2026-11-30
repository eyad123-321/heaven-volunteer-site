/**
 * HEAVEN — small, human interactions.
 * Pointer-follow glow, restrained card tilt, magnetic buttons and a form
 * readiness meter. All listeners are passive and touch never blocks scroll.
 */
export function initInteractions() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  const glow = document.getElementById('cursor-glow');
  if (glow && finePointer && !reduced) {
    window.addEventListener('pointermove', (event) => {
      document.documentElement.style.setProperty('--glow-x', event.clientX + 'px');
      document.documentElement.style.setProperty('--glow-y', event.clientY + 'px');
      glow.classList.add('is-visible');
    }, { passive: true });
    window.addEventListener('pointerout', (event) => {
      if (!event.relatedTarget) glow.classList.remove('is-visible');
    }, { passive: true });
  }

  if (!reduced) {
    document.querySelectorAll('.tilt-card').forEach((card) => {
      let frame = 0;
      let pending = null;

      const apply = () => {
        frame = 0;
        if (!pending) return;
        const { event, rect } = pending;
        const x = (event.clientX - rect.left) / rect.width - 0.5;
        const y = (event.clientY - rect.top) / rect.height - 0.5;
        const strength = event.pointerType === 'touch' ? 3.5 : 7;
        card.style.setProperty('--ry', (x * strength).toFixed(2) + 'deg');
        card.style.setProperty('--rx', (-y * strength).toFixed(2) + 'deg');
        card.style.setProperty('--mx-p', ((x + 0.5) * 100).toFixed(1) + '%');
        card.style.setProperty('--my-p', ((y + 0.5) * 100).toFixed(1) + '%');
      };

      card.addEventListener('pointermove', (event) => {
        if (event.pointerType === 'touch' && event.buttons === 0) return;
        pending = { event: { clientX: event.clientX, clientY: event.clientY, pointerType: event.pointerType }, rect: card.getBoundingClientRect() };
        card.classList.add('is-tilting');
        if (!frame) frame = requestAnimationFrame(apply);
      }, { passive: true });

      const reset = () => {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        pending = null;
        card.classList.remove('is-tilting');
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
        card.style.setProperty('--mx-p', '50%');
        card.style.setProperty('--my-p', '50%');
      };
      card.addEventListener('pointerleave', reset, { passive: true });
      card.addEventListener('pointercancel', reset, { passive: true });
      card.addEventListener('pointerup', (event) => {
        if (event.pointerType !== 'mouse') reset();
      }, { passive: true });
    });

    if (finePointer) {
      document.querySelectorAll('.magnetic').forEach((button) => {
        button.addEventListener('pointermove', (event) => {
          const rect = button.getBoundingClientRect();
          const x = (event.clientX - rect.left - rect.width / 2) * 0.14;
          const y = (event.clientY - rect.top - rect.height / 2) * 0.14;
          button.style.setProperty('--mx', clamp(x, -8, 8).toFixed(1) + 'px');
          button.style.setProperty('--my', clamp(y, -6, 6).toFixed(1) + 'px');
        }, { passive: true });
        button.addEventListener('pointerleave', () => {
          button.style.setProperty('--mx', '0px');
          button.style.setProperty('--my', '0px');
        }, { passive: true });
      });
    }
  }

  const form = document.getElementById('volunteer-form');
  const bar = document.getElementById('form-progress-bar');
  if (form && bar) {
    const groups = new Map();
    form.querySelectorAll('[required]').forEach((el) => {
      const key = el.type === 'radio' ? `radio:${el.name}` : el;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(el);
    });

    const updateProgress = () => {
      let done = 0;
      groups.forEach((items) => {
        const ok = items.some((el) => el.type === 'radio' || el.type === 'checkbox'
          ? el.checked
          : String(el.value || '').trim().length > 0);
        if (ok) done += 1;
      });
      bar.style.width = (groups.size ? (done / groups.size) * 100 : 0).toFixed(1) + '%';
    };

    form.addEventListener('input', updateProgress, { passive: true });
    form.addEventListener('change', updateProgress, { passive: true });
    form.addEventListener('reset', () => requestAnimationFrame(updateProgress));
    updateProgress();
  }
}
