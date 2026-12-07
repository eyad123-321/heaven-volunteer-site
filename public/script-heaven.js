/* ==========================================================================
   HEAVEN — Enhanced Public Site Script
   Three.js 3D hero, GSAP animations, two-path registration, event loading
   ========================================================================== */

(() => {
  'use strict';

  /* ------------------------------------------------------------
     Helpers
     ------------------------------------------------------------ */
  const $ = (id) => document.getElementById(id);
  const escapeHtml = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const showToast = (message) => {
    const toast = $('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    toast.setAttribute('aria-hidden', 'false');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.classList.remove('show');
      toast.setAttribute('aria-hidden', 'true');
    }, 3400);
  };

  /* ------------------------------------------------------------
     Three.js 3D Hero — floating glass sphere with particles
     ------------------------------------------------------------ */
  let heroScene, heroCamera, heroRenderer, heroSphere, heroParticles, heroMouse = { x: 0, y: 0 };
  let heroTime = 0;

  function initThreeHero() {
    const canvas = $('hero-canvas');
    if (!canvas) return;

    // Check WebGL support
    try {
      const testCanvas = document.createElement('canvas');
      const gl = testCanvas.getContext('webgl') || testCanvas.getContext('experimental-webgl');
      if (!gl) throw new Error('No WebGL');
    } catch (e) {
      canvas.style.display = 'none';
      return;
    }

    heroScene = new THREE.Scene();
    heroCamera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
    heroCamera.position.set(0, 0, 5);

    heroRenderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    heroRenderer.setSize(window.innerWidth, window.innerHeight);
    heroRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    heroRenderer.setClearColor(0x070c16, 0);

    // Ambient light
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    heroScene.add(ambientLight);

    // Point light (champagne)
    const pointLight = new THREE.PointLight(0xc6ad83, 2, 10);
    pointLight.position.set(3, 3, 5);
    heroScene.add(pointLight);

    // Point light (soft white)
    const fillLight = new THREE.PointLight(0xffffff, 1, 10);
    fillLight.position.set(-3, -2, 5);
    heroScene.add(fillLight);

    // Glass sphere
    const sphereGeometry = new THREE.IcosahedronGeometry(1.4, 3);
    const sphereMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.1,
      roughness: 0.05,
      transparent: true,
      opacity: 0.15,
      envMapIntensity: 2
    });
    heroSphere = new THREE.Mesh(sphereGeometry, sphereMaterial);
    heroScene.add(heroSphere);

    // Inner glow sphere
    const glowGeometry = new THREE.IcosahedronGeometry(1.5, 2);
    const glowMaterial = new THREE.MeshBasicMaterial({
      color: 0xc6ad83,
      transparent: true,
      opacity: 0.08,
      side: THREE.BackSide
    });
    const glow = new THREE.Mesh(glowGeometry, glowMaterial);
    heroScene.add(glow);

    // Particles
    const particleCount = 150;
    const particleGeometry = new THREE.BufferGeometry();
    const particlePositions = new Float32Array(particleCount * 3);
    const particleScales = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      particlePositions[i * 3] = (Math.random() - 0.5) * 12;
      particlePositions[i * 3 + 1] = (Math.random() - 0.5) * 12;
      particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 8;
      particleScales[i] = Math.random() * 0.05 + 0.01;
    }
    particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMaterial = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.04,
      transparent: true,
      opacity: 0.6,
      sizeAttenuation: true
    });
    heroParticles = new THREE.Points(particleGeometry, particleMaterial);
    heroScene.add(heroParticles);

    // Handle resize
    window.addEventListener('resize', () => {
      heroCamera.aspect = window.innerWidth / window.innerHeight;
      heroCamera.updateProjectionMatrix();
      heroRenderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Mouse interaction
    window.addEventListener('mousemove', (e) => {
      heroMouse.x = (e.clientX / window.innerWidth) - 0.5;
      heroMouse.y = (e.clientY / window.innerHeight) - 0.5;
    });

    // Animate
    function animate() {
      heroTime += 0.01;

      if (heroSphere) {
        heroSphere.rotation.x += 0.005;
        heroSphere.rotation.y += 0.008;
        heroSphere.position.y = Math.sin(heroTime * 0.5) * 0.15;
        heroSphere.position.x = Math.cos(heroTime * 0.3) * 0.1;
      }

      if (heroParticles) {
        heroParticles.rotation.y -= 0.001;
        heroParticles.rotation.x += 0.0005;
      }

      // Mouse-responsive depth
      if (heroSphere) {
        heroSphere.rotation.x += heroMouse.y * 0.01;
        heroSphere.rotation.y += heroMouse.x * 0.01;
      }

      heroRenderer.render(heroScene, heroCamera);
      requestAnimationFrame(animate);
    }

    animate();
  }

  /* ------------------------------------------------------------
     GSAP Animations
     ------------------------------------------------------------ */
  function initGSAP() {
    if (typeof gsap === 'undefined') return;

    gsap.registerPlugin(ScrollTrigger);

    // Respect reduced motion
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.querySelectorAll('.reveal').forEach(el => el.classList.add('visible'));
      return;
    }

    // Hero entrance
    gsap.from('.hero-headline', {
      y: 40,
      opacity: 0,
      duration: 1.2,
      ease: 'power3.out',
      delay: 0.3
    });

    gsap.from('.hero-subhead', {
      y: 30,
      opacity: 0,
      duration: 1.2,
      ease: 'power3.out',
      delay: 0.6
    });

    gsap.from('.hero-actions', {
      y: 30,
      opacity: 0,
      duration: 1,
      ease: 'power3.out',
      delay: 0.9
    });

    // Section reveals
    gsap.utils.toArray('.section').forEach((section) => {
      gsap.from(section.querySelectorAll('.glass-card, .section-lead, h2'), {
        scrollTrigger: {
          trigger: section,
          start: 'top 80%',
          end: 'bottom 20%',
          toggleActions: 'play none none reverse'
        },
        y: 40,
        opacity: 0,
        duration: 0.8,
        ease: 'power3.out',
        stagger: 0.15
      });
    });
  }

  /* ------------------------------------------------------------
     Navigation
     ------------------------------------------------------------ */
  function initNavigation() {
    const header = $('site-header');
    const menuToggle = $('menu-toggle');
    const mobileNav = $('mobile-nav');
    const navLinks = document.querySelectorAll('.nav-links a, .mobile-nav a');

    // Scroll-aware header
    let lastScrollY = window.scrollY;
    window.addEventListener('scroll', () => {
      const currentScrollY = window.scrollY;
      if (header) {
        if (currentScrollY > 24) {
          header.classList.add('scrolled');
        } else {
          header.classList.remove('scrolled');
        }
      }

      // Update active nav link
      const fromTop = currentScrollY + 100;
      navLinks.forEach(link => {
        const section = document.querySelector(link.getAttribute('href'));
        if (section && section.offsetTop <= fromTop && section.offsetTop + section.offsetHeight > fromTop) {
          document.querySelectorAll('.nav-links a, .mobile-nav a').forEach(l => l.classList.remove('active'));
          link.classList.add('active');
        }
      });

      lastScrollY = currentScrollY;
    }, { passive: true });

    // Mobile menu
    if (menuToggle && mobileNav) {
      menuToggle.addEventListener('click', () => {
        const expanded = menuToggle.getAttribute('aria-expanded') === 'true';
        menuToggle.setAttribute('aria-expanded', String(!expanded));
        mobileNav.classList.toggle('open');
      });

      navLinks.forEach(link => {
        link.addEventListener('click', () => {
          mobileNav.classList.remove('open');
          menuToggle.setAttribute('aria-expanded', 'false');
        });
      });

      document.addEventListener('click', (e) => {
        if (mobileNav.classList.contains('open') && !mobileNav.contains(e.target) && !menuToggle.contains(e.target)) {
          mobileNav.classList.remove('open');
          menuToggle.setAttribute('aria-expanded', 'false');
        }
      });
    }
  }

  /* ------------------------------------------------------------
     Registration — Two paths
     ------------------------------------------------------------ */
  let selectedPath = 'community';
  const registrationContainer = $('registration-container');

  function selectPath(path) {
    selectedPath = path;
    $('path-community').classList.toggle('btn-primary', path === 'community');
    $('path-community').classList.toggle('btn-glass', path !== 'community');
    $('path-volunteer').classList.toggle('btn-primary', path === 'volunteer');
    $('path-volunteer').classList.toggle('btn-glass', path !== 'volunteer');
    renderRegistrationForm();
  }

  function renderRegistrationForm() {
    if (!registrationContainer) return;

    const isVolunteer = selectedPath === 'volunteer';
    const title = isVolunteer
      ? 'Become a HEAVEN Volunteer'
      : 'Join the HEAVEN Community';
    const subtitle = isVolunteer
      ? 'Your time and kindness will make a real difference. Tell us how you want to help.'
      : 'Grow your talents, find your people, and belong to something meaningful.'

    registrationContainer.innerHTML = `
      <div style="text-align:center;margin-bottom:var(--space-5);">
        <h2 style="font-size:clamp(1.75rem,4vw+1rem,2.75rem);margin-bottom:var(--space-1);">${escapeHtml(title)}</h2>
        <p style="color:var(--text-secondary);font-size:1rem;line-height:1.7;">${escapeHtml(subtitle)}</p>
      </div>
      <form id="heaven-registration-form" novalidate>
        <!-- Step 1: About You -->
        <div class="form-step" data-step="1">
          <div class="form-group">
            <label class="form-label" for="reg-name">Full name <span style="color:var(--heaven-champagne);">*</span></label>
            <input type="text" id="reg-name" name="name" class="form-input" required placeholder="Your full name">
            <span class="field-error" data-error-for="name"></span>
          </div>
          <div class="form-group">
            <label class="form-label" for="reg-email">Email address <span style="color:var(--heaven-champagne);">*</span></label>
            <input type="email" id="reg-email" name="email" class="form-input" required placeholder="you@example.com">
            <span class="field-error" data-error-for="email"></span>
          </div>
          <div class="form-group">
            <label class="form-label" for="reg-phone">Phone number <span style="color:var(--heaven-champagne);">*</span></label>
            <input type="tel" id="reg-phone" name="number" class="form-input" required placeholder="+20 123 456 7890">
            <span class="field-error" data-error-for="number"></span>
          </div>
          <div class="form-group">
            <label class="form-label" for="reg-age">Age <span style="color:var(--heaven-champagne);">*</span></label>
            <input type="number" id="reg-age" name="age" class="form-input" min="10" max="100" required>
            <span class="field-error" data-error-for="age"></span>
          </div>
          <div class="form-group">
            <label class="form-label" for="reg-city">City / area <span style="color:var(--heaven-champagne);">*</span></label>
            <input type="text" id="reg-city" name="city" class="form-input" required placeholder="Your city or area">
            <span class="field-error" data-error-for="city"></span>
          </div>
        </div>

        <!-- Step 2: Availability & Contact -->
        <div class="form-step" data-step="2">
          <div class="form-group">
            <label class="form-label" for="reg-availability">When can you usually help? <span style="color:var(--heaven-champagne);">*</span></label>
            <select id="reg-availability" name="availability" class="form-input" required>
              <option value="">Choose your availability</option>
              <option value="weekends">Weekends</option>
              <option value="weekdays">Weekdays</option>
              <option value="evenings">Evenings</option>
              <option value="flexible">Flexible / varies</option>
            </select>
            <span class="field-error" data-error-for="availability"></span>
          </div>
          <div class="choice-group">
            <label class="form-label" for="reg-contact-pref">How should we contact you? <span style="color:var(--heaven-champagne);">*</span></label>
            <label class="choice-item">
              <input type="radio" name="contactPreference" value="whatsapp" required>
              <span>WhatsApp</span>
            </label>
            <label class="choice-item">
              <input type="radio" name="contactPreference" value="email" required>
              <span>Email</span>
            </label>
            <label class="choice-item">
              <input type="radio" name="contactPreference" value="phone" required>
              <span>Phone call</span>
            </label>
          </div>
          <span class="field-error" data-error-for="contactPreference"></span>
        </div>

        <!-- Step 3: Background -->
        <div class="form-step" data-step="3">
          <div class="choice-group">
            <label class="form-label" for="reg-experience">Have you volunteered before? <span style="color:var(--heaven-champagne);">*</span></label>
            <label class="choice-item">
              <input type="radio" name="experience" value="yes" onchange="toggleExperience(this)">
              <span>Yes</span>
            </label>
            <label class="choice-item">
              <input type="radio" name="experience" value="no" onchange="toggleExperience(this)">
              <span>No, this is my first time</span>
            </label>
          </div>
          <span class="field-error" data-error-for="experience"></span>

          <div id="reg-experience-details" style="display:none;margin-top:1rem;">
            <div class="form-group">
              <label class="form-label" for="reg-exp-details">Tell us about your experience <span style="color:var(--heaven-champagne);">*</span></label>
              <textarea id="reg-exp-details" name="experienceDetails" class="form-input" rows="3" placeholder="What have you done before?"></textarea>
              <span class="field-error" data-error-for="experience-text"></span>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="reg-past">What did you do in the past? <span style="color:var(--heaven-champagne);">*</span></label>
            <textarea id="reg-past" name="past" class="form-input" rows="3" placeholder="A little about your background..."></textarea>
            <span class="field-error" data-error-for="past"></span>
          </div>

          <div class="form-group">
            <label class="form-label">What role do you want to be part of? <span style="color:var(--heaven-champagne);">*</span></label>
            <div class="choice-group" style="flex-direction:row;flex-wrap:wrap;">
              <label class="choice-item" style="flex:1;min-width:120px;">
                <input type="checkbox" name="skills" value="dreamer">
                <span>Dreamer</span>
              </label>
              <label class="choice-item" style="flex:1;min-width:120px;">
                <input type="checkbox" name="skills" value="creator">
                <span>Creator</span>
              </label>
              <label class="choice-item" style="flex:1;min-width:120px;">
                <input type="checkbox" name="skills" value="thinker">
                <span>Thinker</span>
              </label>
              <label class="choice-item" style="flex:1;min-width:120px;">
                <input type="checkbox" name="skills" value="professional">
                <span>Professional</span>
              </label>
              <label class="choice-item" style="flex:1;min-width:120px;">
                <input type="checkbox" name="skills" value="volunteer">
                <span>Volunteer</span>
              </label>
              <label class="choice-item" style="flex:1;min-width:120px;">
                <input type="checkbox" name="skills" value="leader">
                <span>Future Leader</span>
              </label>
            </div>
            <span class="field-error" data-error-for="skills"></span>
          </div>
        </div>

        <!-- Step 4: Skills & Dreams -->
        <div class="form-step" data-step="4">
          <div class="form-group">
            <label class="form-label" for="reg-idea">What is your idea? <span style="color:var(--heaven-champagne);">*</span></label>
            <textarea id="reg-idea" name="idea" class="form-input" rows="4" placeholder="Big or small, what idea do you want to grow?"></textarea>
            <span class="field-error" data-error-for="idea"></span>
          </div>
          <div class="form-group">
            <label class="form-label" for="reg-business">A small business or project you want to grow <span style="color:var(--text-muted);">(optional)</span></label>
            <textarea id="reg-business" name="businessIdea" class="form-input" rows="3" placeholder="Anything you are building or want to build..."></textarea>
          </div>
          <div class="form-group">
            <label class="form-label" for="reg-more">What would you love us to know about you?</label>
            <textarea id="reg-more" name="more" class="form-input" rows="3" placeholder="Your story, your passions, anything..."></textarea>
          </div>
        </div>

        <!-- Step 5: Review & Consent -->
        <div class="form-step" data-step="5">
          <div class="form-group">
            <label class="form-label">Review your application</label>
            <div id="reg-summary" style="background:rgba(255,255,255,0.04);border:1px solid var(--border-faint);border-radius:var(--radius-md);padding:1.5rem;font-size:0.9rem;color:var(--text-secondary);line-height:1.7;margin-bottom:1.5rem;">
              <em style="color:var(--text-muted);">Review will appear here when you reach this step.</em>
            </div>
          </div>
          <div class="choice-item" style="padding:1rem;">
            <input type="checkbox" name="consent" id="reg-consent" required>
            <span style="font-size:0.9rem;color:var(--text-secondary);line-height:1.6;">
              I consent to HEAVEN using these details only to contact me about volunteering and community opportunities.
            </span>
          </div>
          <span class="field-error" data-error-for="consent" style="margin-top:0.5rem;"></span>
        </div>

        <!-- Step navigation -->
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:var(--space-5);padding-top:var(--space-4);border-top:1px solid var(--border-faint);">
          <button type="button" class="btn btn-ghost" id="reg-back" style="display:none;">Back</button>
          <div style="font-size:0.85rem;color:var(--text-muted);">Step <span id="reg-current-step">1</span> of 5</div>
          <button type="button" class="btn btn-primary" id="reg-next">Continue</button>
          <button type="submit" class="btn btn-primary" id="reg-submit" style="display:none;">Submit Application</button>
        </div>
      </form>
    `;

    initRegistrationForm();
  }

  function toggleExperience(radio) {
    const details = $('reg-experience-details');
    if (radio.value === 'yes') {
      details.style.display = 'block';
    } else {
      details.style.display = 'none';
    }
  }

  function initRegistrationForm() {
    const form = $('heaven-registration-form');
    const steps = Array.from(form.querySelectorAll('.form-step'));
    let currentStep = 1;

    const updateStepUI = () => {
      steps.forEach((step, index) => {
        step.classList.toggle('is-active', index + 1 === currentStep);
      });
      $('reg-current-step').textContent = currentStep;
      $('reg-back').style.display = currentStep === 1 ? 'none' : 'inline-flex';
      $('reg-next').style.display = currentStep === 5 ? 'none' : 'inline-flex';
      $('reg-submit').style.display = currentStep === 5 ? 'inline-flex' : 'none';

      if (currentStep === 5) {
        buildSummary();
      }
    };

    const validateStep = (stepNum) => {
      const step = steps[stepNum - 1];
      let ok = true;
      const required = step.querySelectorAll('[required]');
      required.forEach(field => {
        field.classList.remove('invalid');
        if (!field.value.trim()) {
          field.classList.add('invalid');
          ok = false;
        }
      });
      const consent = form.querySelector('input[name="consent"]');
      if (currentStep === 5 && consent && !consent.checked) {
        consent.classList.add('invalid');
        ok = false;
      }
      const skills = form.querySelectorAll('input[name="skills"]:checked');
      if (currentStep === 3 && skills.length === 0) {
        ok = false;
        showToast('Please choose at least one role.');
      }
      return ok;
    };

    $('reg-next').addEventListener('click', () => {
      if (validateStep(currentStep)) {
        currentStep = Math.min(currentStep + 1, 5);
        updateStepUI();
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });

    $('reg-back').addEventListener('click', () => {
      currentStep = Math.max(currentStep - 1, 1);
      updateStepUI();
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!validateStep(5)) return;

      const formData = new FormData(form);
      const payload = {
        clientId: crypto.randomUUID(),
        name: formData.get('name'),
        number: formData.get('number'),
        age: formData.get('age'),
        email: formData.get('email'),
        city: formData.get('city'),
        availability: formData.get('availability'),
        contactPreference: formData.get('contactPreference'),
        experience: formData.get('experience'),
        experienceDetails: formData.get('experienceDetails') || '',
        past: formData.get('past'),
        skills: formData.getAll('skills'),
        idea: formData.get('idea'),
        businessIdea: formData.get('businessIdea') || '',
        more: formData.get('more') || '',
        consent: formData.get('consent') || 'yes',
        applicationType: selectedPath,
        submittedAt: new Date().toISOString(),
        status: 'pending'
      };

      const btn = $('reg-submit');
      const originalText = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Sending…';

      try {
        const api = window.HEAVEN_API_URL;
        const url = api ? `${api}${api.includes('?') ? '&' : '?'}action=submit` : '/api/applications';
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) throw new Error(data.error || 'Could not submit your application.');

        showToast('Application submitted successfully!');
        form.reset();
        currentStep = 1;
        updateStepUI();
        btn.disabled = false;
        btn.textContent = originalText;
        showToast('Thank you! We will contact you soon.');
      } catch (err) {
        showToast(err.message || 'Saved locally. Please try again.');
        btn.disabled = false;
        btn.textContent = originalText;
      }
    });

    updateStepUI();
  }

  function buildSummary() {
    const summary = $('reg-summary');
    if (!summary) return;
    const form = $('heaven-registration-form');
    const formData = new FormData(form);
    const html = `
      <p><strong>Name:</strong> ${escapeHtml(formData.get('name'))}</p>
      <p><strong>Email:</strong> ${escapeHtml(formData.get('email'))}</p>
      <p><strong>Phone:</strong> ${escapeHtml(formData.get('number'))}</p>
      <p><strong>Age:</strong> ${escapeHtml(formData.get('age'))}</p>
      <p><strong>City:</strong> ${escapeHtml(formData.get('city'))}</p>
      <p><strong>Availability:</strong> ${escapeHtml(formData.get('availability'))}</p>
      <p><strong>Contact:</strong> ${escapeHtml(formData.get('contactPreference'))}</p>
      <p><strong>Experience:</strong> ${escapeHtml(formData.get('experience'))}</p>
      <p><strong>Roles:</strong> ${formData.getAll('skills').join(', ')}</p>
      <p><strong>Idea:</strong> ${escapeHtml(formData.get('idea'))}</p>
      <p><strong>Path:</strong> ${selectedPath === 'volunteer' ? 'Volunteer' : 'Community Member'}</p>
    `;
    summary.innerHTML = html;
  }

  /* ------------------------------------------------------------
     Events loading from backend
     ------------------------------------------------------------ */
  async function loadEvents() {
    const grid = $('events-grid');
    const empty = $('events-empty');
    const status = $('events-status');
    if (!grid) return;

    try {
      const api = window.HEAVEN_API_URL;
      const url = api ? `${api}${api.includes('?') ? '&' : '?'}action=publicConfig` : '/api/public-config';
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      const data = await res.json();
      if (data.ok && data.events && data.events.length > 0) {
        grid.innerHTML = data.events.map(ev => `
          <article class="event-card">
            <div class="event-card-content">
              <span class="event-card-date">${escapeHtml(ev.date || 'Upcoming')}</span>
              <h3>${escapeHtml(ev.title)}</h3>
              ${ev.description ? `<p>${escapeHtml(ev.description)}</p>` : ''}
              ${ev.location ? `<div class="event-card-location"><span aria-hidden="true">⌖</span> ${escapeHtml(ev.location)}</div>` : ''}
            </div>
          </article>
        `).join('');
        if (empty) empty.style.display = 'none';
        if (status) status.textContent = `${data.events.length} published initiative${data.events.length === 1 ? '' : 's'}`;
      } else {
        grid.style.display = 'none';
        if (status) status.textContent = 'No published events right now — new dates will appear here.';
      }
    } catch (e) {
      grid.style.display = 'none';
      if (status) status.textContent = 'Live initiatives are unavailable right now.';
    }
  }

  /* ------------------------------------------------------------
     Init
     ------------------------------------------------------------ */
  document.addEventListener('DOMContentLoaded', () => {
    initThreeHero();
    initGSAP();
    initNavigation();
    selectPath('community');
    loadEvents();
    $('year') && ($('year').textContent = new Date().getFullYear());
  });

  // Expose for inline handlers
  window.selectPath = selectPath;
  window.toggleExperience = toggleExperience;

})();