const states = [
  {
    status: 'Protected',
    timeLabel: 'Next check-in',
    time: '90 days',
    progress: 8,
    balance: '2.40 OKB',
    feedback: 'The owner is active. The heir cannot start a claim yet.',
    primary: 'Advance 90 days',
    checkIn: false,
    step: 0
  },
  {
    status: 'Inactive',
    timeLabel: 'Inactivity elapsed',
    time: '90 / 90 days',
    progress: 38,
    balance: '2.40 OKB',
    feedback: 'The inactivity period has elapsed. The heir can now sign a claim—or the owner can check in.',
    primary: 'Heir starts claim',
    checkIn: true,
    step: 1
  },
  {
    status: 'Claimed',
    timeLabel: 'Challenge remaining',
    time: '30 days',
    progress: 70,
    balance: '2.40 OKB',
    feedback: 'A signed heir claim is active. The owner can still cancel it by checking in before the challenge window closes.',
    primary: 'Complete challenge',
    checkIn: true,
    step: 2
  },
  {
    status: 'Released',
    timeLabel: 'Challenge complete',
    time: '0 days',
    progress: 100,
    balance: '0.00 OKB',
    feedback: 'The challenge window closed. The remaining vault balance was released to the signed heir payout address.',
    primary: 'Run it again',
    checkIn: false,
    step: 3
  }
];

let currentState = 0;
const statusEl = document.querySelector('#demo-status');
const timeLabelEl = document.querySelector('#demo-time-label');
const timeEl = document.querySelector('#demo-time');
const balanceEl = document.querySelector('#demo-balance');
const feedbackEl = document.querySelector('#demo-feedback');
const primaryEl = document.querySelector('#demo-primary');
const checkInEl = document.querySelector('#demo-checkin');
const resetEl = document.querySelector('#demo-reset');
const timelineEl = document.querySelector('#timeline-fill');
const journeyItems = [...document.querySelectorAll('.journey-list li')];

function renderDemo(message) {
  const state = states[currentState];
  statusEl.textContent = state.status;
  timeLabelEl.textContent = state.timeLabel;
  timeEl.textContent = state.time;
  balanceEl.textContent = state.balance;
  feedbackEl.textContent = message || state.feedback;
  primaryEl.innerHTML = `${state.primary} <span aria-hidden="true">→</span>`;
  checkInEl.hidden = !state.checkIn;
  timelineEl.style.width = `${state.progress}%`;

  journeyItems.forEach((item, index) => {
    item.classList.toggle('is-active', index === state.step);
    item.classList.toggle('is-complete', index < state.step);
  });
}

primaryEl.addEventListener('click', () => {
  if (currentState === states.length - 1) {
    currentState = 0;
    renderDemo('Simulation reset. The owner is active and the vault is protected.');
    return;
  }
  currentState += 1;
  renderDemo();
});

checkInEl.addEventListener('click', () => {
  const wasClaimActive = currentState === 2;
  currentState = 0;
  renderDemo(wasClaimActive
    ? 'Owner check-in accepted. The active claim was cancelled, the epoch advanced, and the inactivity clock restarted.'
    : 'Owner check-in accepted. The inactivity clock restarted before a claim could begin.');
});

resetEl.addEventListener('click', () => {
  currentState = 0;
  renderDemo('Simulation reset. The owner is active and the vault is protected.');
});

renderDemo();

const barsContainer = document.querySelector('#signal-bars');
if (barsContainer) {
  const bars = Array.from({ length: 48 }, (_, index) => {
    const wave = Math.abs(Math.sin(index * 0.57)) * 0.65 + Math.abs(Math.cos(index * 0.19)) * 0.35;
    const bar = document.createElement('span');
    bar.style.setProperty('--height', `${18 + wave * 290}px`);
    bar.style.setProperty('--opacity', `${0.25 + wave * 0.7}`);
    bar.style.setProperty('--delay', `${(index % 9) * -0.22}s`);
    return bar;
  });
  barsContainer.append(...bars);
}

const menuToggle = document.querySelector('[data-menu-toggle]');
const mobileNav = document.querySelector('[data-mobile-nav]');

function closeMenu() {
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.setAttribute('aria-label', 'Open navigation');
  mobileNav.hidden = true;
  document.body.classList.remove('menu-open');
}

menuToggle.addEventListener('click', () => {
  const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
  if (isOpen) {
    closeMenu();
    return;
  }
  menuToggle.setAttribute('aria-expanded', 'true');
  menuToggle.setAttribute('aria-label', 'Close navigation');
  mobileNav.hidden = false;
  document.body.classList.add('menu-open');
});

mobileNav.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menuToggle.focus();
  }
});

const revealItems = document.querySelectorAll('.reveal');
if ('IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px' });
  revealItems.forEach((item) => revealObserver.observe(item));
} else {
  revealItems.forEach((item) => item.classList.add('is-visible'));
}

const scrollProgressBar = document.querySelector('#scroll-progress-bar');
let scrollTicking = false;
function updateScrollProgress() {
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  const progress = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
  if (scrollProgressBar) scrollProgressBar.style.transform = `scaleX(${progress})`;
  scrollTicking = false;
}
window.addEventListener('scroll', () => {
  if (!scrollTicking) {
    requestAnimationFrame(updateScrollProgress);
    scrollTicking = true;
  }
}, { passive: true });
window.addEventListener('resize', updateScrollProgress);
updateScrollProgress();

const storySteps = [...document.querySelectorAll('[data-story-step]')];
function setStoryStep(index) {
  storySteps.forEach((step, stepIndex) => step.classList.toggle('is-active', stepIndex === index));
  const current = document.querySelector('#story-current');
  const progress = document.querySelector('#story-progress-bar');
  if (current) current.textContent = String(index + 1).padStart(2, '0');
  if (progress) progress.style.width = `${((index + 1) / storySteps.length) * 100}%`;
}
if (storySteps.length && 'IntersectionObserver' in window) {
  const storyObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) setStoryStep(Number(entry.target.dataset.storyStep));
    });
  }, { rootMargin: '-38% 0px -38% 0px', threshold: 0 });
  storySteps.forEach((step) => storyObserver.observe(step));
}

function initParticleField(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const dark = canvas.dataset.particleTheme === 'dark';
  const colors = dark ? { dot: '244,239,228', line: '237,89,55' } : { dot: '25,24,22', line: '237,89,55' };
  const pointer = { x: -1000, y: -1000 };
  let width = 0;
  let height = 0;
  let particles = [];
  let frameId = null;
  let inView = true;

  function seedParticles() {
    const count = Math.min(76, Math.max(24, Math.floor((width * height) / 18000)));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.28,
      vy: (Math.random() - 0.5) * 0.28,
      size: 0.7 + Math.random() * 1.5
    }));
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    if (!width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seedParticles();
    if (reducedMotion.matches) draw(0);
  }

  function draw(time = 0) {
    ctx.clearRect(0, 0, width, height);
    for (const particle of particles) {
      if (!reducedMotion.matches) {
        particle.x += particle.vx + Math.sin((particle.y + time * 0.00018) * 0.012) * 0.07;
        particle.y += particle.vy;
        const dx = particle.x - pointer.x;
        const dy = particle.y - pointer.y;
        const distance = Math.hypot(dx, dy);
        if (distance < 110 && distance > 0) {
          particle.x += (dx / distance) * 0.55;
          particle.y += (dy / distance) * 0.55;
        }
        if (particle.x < -10) particle.x = width + 10;
        if (particle.x > width + 10) particle.x = -10;
        if (particle.y < -10) particle.y = height + 10;
        if (particle.y > height + 10) particle.y = -10;
      }
    }

    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const a = particles[i];
        const b = particles[j];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (distance < 120) {
          ctx.strokeStyle = `rgba(${colors.line},${(1 - distance / 120) * (dark ? 0.16 : 0.09)})`;
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    for (const particle of particles) {
      ctx.fillStyle = `rgba(${colors.dot},${dark ? 0.34 : 0.22})`;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
    }

    frameId = !reducedMotion.matches && inView && !document.hidden ? requestAnimationFrame(draw) : null;
  }

  function start() {
    if (frameId !== null) return;
    if (reducedMotion.matches) draw(0);
    else frameId = requestAnimationFrame(draw);
  }

  function stop() {
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
  }

  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      inView = entries[0].isIntersecting;
      if (inView) start();
      else stop();
    }, { rootMargin: '120px' }).observe(canvas);
  }
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : start());
  reducedMotion.addEventListener('change', () => {
    stop();
    if (reducedMotion.matches) draw(0);
    else start();
  });
  window.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
  }, { passive: true });
  window.addEventListener('pointerout', () => {
    pointer.x = -1000;
    pointer.y = -1000;
  });
  resize();
  start();
}

document.querySelectorAll('[data-particle-field]').forEach(initParticleField);
