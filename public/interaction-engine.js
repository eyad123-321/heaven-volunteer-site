/**
 * HEAVEN — small, human interactions.
 *
 * A restrained card tilt with a pointer spotlight, magnetic buttons on fine
 * pointers only, and the live form-readiness meter. Every listener is passive,
 * touch scrolling is never blocked, and reduced motion disables all of it.
 */
export function initInteractions() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  if (!reduced && finePointer) {
    document.querySelectorAll('.tilt-card').forEach((card) => {
      let frame = 0;
      let rect = null;
      let pointerX = 0;
      let pointerY = 0;
      let active = false;

      const apply = () => {
        frame = 0;
        if (!rect || !active) return;
        const x = (pointerX - rect.left) / rect.width - 0.5;
        const y = (pointerY - rect.top) / rect.height - 0.5;
        const strength = 3.4;
        card.style.setProperty('--ry', `${(x * strength).toFixed(2)}deg`);
        card.style.setProperty('--rx', `${(-y * strength).toFixed(2)}deg`);
        card.style.setProperty('--mx-p', `${((x + 0.5) * 100).toFixed(1)}%`);
        card.style.setProperty('--my-p', `${((y + 0.5) * 100).toFixed(1)}%`);
      };

      card.addEventListener('pointerenter', (event) => {
        if (event.pointerType !== 'mouse') return;
        rect = card.getBoundingClientRect();
        active = true;
        card.classList.add('is-tilting');
        pointerX = event.clientX;
        pointerY = event.clientY;
        if (!frame) frame = requestAnimationFrame(apply);
      }, { passive: true });

      card.addEventListener('pointermove', (event) => {
        if (!active || event.pointerType !== 'mouse') return;
        pointerX = event.clientX;
        pointerY = event.clientY;
        if (!frame) frame = requestAnimationFrame(apply);
      }, { passive: true });

      const reset = () => {
        active = false;
        rect = null;
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        card.classList.remove('is-tilting');
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
        card.style.setProperty('--mx-p', '50%');
        card.style.setProperty('--my-p', '50%');
      };

      card.addEventListener('pointerleave', reset, { passive: true });
      card.addEventListener('pointercancel', reset, { passive: true });
    });

    document.querySelectorAll('.magnetic').forEach((button) => {
      button.addEventListener('pointermove', (event) => {
        const rect = button.getBoundingClientRect();
        const x = (event.clientX - rect.left - rect.width / 2) * 0.12;
        const y = (event.clientY - rect.top - rect.height / 2) * 0.12;
        button.style.setProperty('--mx', `${clamp(x, -7, 7).toFixed(1)}px`);
        button.style.setProperty('--my', `${clamp(y, -5, 5).toFixed(1)}px`);
      }, { passive: true });

      const release = () => {
        button.style.setProperty('--mx', '0px');
        button.style.setProperty('--my', '0px');
      };
      button.addEventListener('pointerleave', release, { passive: true });
      button.addEventListener('blur', release);
    });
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
        const ok = items.some((el) => (el.type === 'radio' || el.type === 'checkbox'
          ? el.checked
          : String(el.value || '').trim().length > 0));
        if (ok) done += 1;
      });
      bar.style.width = `${(groups.size ? (done / groups.size) * 100 : 0).toFixed(1)}%`;
    };

    form.addEventListener('input', updateProgress, { passive: true });
    form.addEventListener('change', updateProgress, { passive: true });
    form.addEventListener('reset', () => requestAnimationFrame(updateProgress));
    updateProgress();
  }
}
