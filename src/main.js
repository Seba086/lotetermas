import './styles.css';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import logoSvg from './assets/logo.svg?raw';
import { CONFIG } from './config.js';
import { initSlider } from './slider.js';
import { initGallery } from './gallery.js';
import { initVolume, initWaffles } from './lot-graphics.js';
import { initStory } from './story.js';
import { initStages } from './stages.js';

gsap.registerPlugin(ScrollTrigger);

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const nf = new Intl.NumberFormat('es-AR');
// ayocin: números en Azeret Mono, puntuación en la sans
const metricHTML = (n) => nf.format(n).replace(/[.,]/g, '<span class="metric__punct">$&</span>');

/* ---------- logo ---------- */
$$('[data-logo]').forEach((el) => { el.innerHTML = logoSvg; });

/* ---------- smooth scroll (desactivado con reduced motion) ---------- */
let lenis = null;
if (!reduced) {
  lenis = new Lenis({ duration: 1.1, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

// Anclas internas: respetan Lenis
$$('a[href^="#"]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href');
    if (id.length < 2) return;
    const target = $(id);
    if (!target) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(target, { offset: id === '#inicio' ? 0 : -8 });
    else target.scrollIntoView({ behavior: 'auto' });
    history.replaceState(null, '', id);
  });
});

/* ---------- botón de WhatsApp: aparece al dejar el hero ---------- */
const hero = $('.hero');
const waBtn = $('[data-wa]');
const storyEl = $('[data-story]');
function onScrollWa() {
  // tampoco tapa los controles del slider del lote
  const r = storyEl.getBoundingClientRect();
  const overControls = r.bottom > window.innerHeight - 40 && r.bottom < window.innerHeight + 140;
  waBtn.classList.toggle('is-hidden', window.scrollY < hero.offsetHeight * 0.6 || overControls);
}
window.addEventListener('scroll', onScrollWa, { passive: true });
onScrollWa();

// Nav activa
$$('.site-nav a').forEach((link) => {
  const section = $(link.getAttribute('href'));
  if (!section) return;
  ScrollTrigger.create({
    trigger: section,
    start: 'top center',
    end: 'bottom center',
    onToggle: ({ isActive }) => link.setAttribute('aria-current', isActive ? 'true' : 'false'),
  });
});

/* ---------- estado de pausa compartido (slider + videos de fondo) ---------- */
// Con reduced motion todo arranca pausado; el botón de pausa del hero controla ambos
const motion = {
  paused: reduced,
  canPlay(v) { return !this.paused || (!reduced && v.hasAttribute('data-continuous')); },
  subs: [],
  set(p) { this.paused = p; this.subs.forEach((fn) => fn(p)); },
};

/* ---------- videos de las bandas: reproducción cerca del viewport ---------- */
const bandVideos = $$('.video-band [data-video], .story [data-video]');
const inViewVideos = new Set();
function loadVideo(v) {
  const sources = $$('source[data-src]:not([src])', v);
  if (!sources.length) return;
  v.preload = 'auto';
  sources.forEach((source) => { source.src = source.dataset.src; });
  v.load();
}

// Darle al hero un cuadro para mostrar su portada antes de precargar el lote.
const heroPoster = new Image();
heroPoster.src = $('#hs-1 video').poster;
heroPoster.decode().catch(() => {}).then(() => {
  requestAnimationFrame(() => requestAnimationFrame(() => loadVideo($('[data-video]', storyEl))));
});
const videoIO = new IntersectionObserver((entries) => {
  entries.forEach(({ target: v, isIntersecting }) => {
    if (isIntersecting) {
      inViewVideos.add(v);
      loadVideo(v);
      if (motion.canPlay(v)) v.play().catch(() => {});
    } else {
      inViewVideos.delete(v);
      v.pause();
    }
  });
}, { rootMargin: '200px 0px' });
bandVideos.forEach((v) => videoIO.observe(v));
motion.subs.push(() => inViewVideos.forEach((v) => (motion.canPlay(v) ? v.play().catch(() => {}) : v.pause())));

/* ---------- hero, galería y gráficos ---------- */
const heroSlider = $('[data-hs]');
if (reduced) heroSlider.querySelectorAll('video').forEach((v) => { v.removeAttribute('autoplay'); v.pause(); });
initSlider(heroSlider, { reduced, motion });
initGallery($('[data-gallery]'), { reduced, motion });
const volume = initVolume({ reduced });
initWaffles({ reduced });
initStory($('[data-story]'), { reduced, motion });
initStages($('[data-stages]'), { reduced, motion });

/* ---------- calculadora del lote ---------- */
const FOS = 0.5;
const FOT = 0.5;
const MAX = 10000;
const range = $('[data-lot-range]');
const out = {
  lot: $('[data-lot-out]'),
  fos: $('[data-fos-out]'),
  fot: $('[data-fot-out]'),
  fosBar: $('[data-fos-bar]'),
  fotBar: $('[data-fot-bar]'),
  live: $('[data-calc-live]'),
};
const plan = {
  lot: $('[data-plan-lot]'),
  fos: $('[data-plan-fos]'),
  tagLot: $('[data-plan-tag-lot]'),
  tagFos: $('[data-plan-tag-fos]'),
};
const W = 360, H = 260, CX = 200, CY = 150;
let liveTimer;
function updateCalc() {
  const s = Number(range.value);
  const fos = s * FOS;
  const fot = s * FOT;
  out.lot.textContent = nf.format(s);
  out.fos.textContent = nf.format(fos);
  out.fot.textContent = nf.format(fot);
  out.fosBar.style.transform = `scaleX(${fos / (MAX * FOT)})`;
  out.fotBar.style.transform = `scaleX(${fot / (MAX * FOT)})`;
  range.style.setProperty('--p', `${((s - 5000) / 5000) * 100}%`);
  range.setAttribute('aria-valuetext', `${nf.format(s)} metros cuadrados`);

  // Planta proporcional: el área del rectángulo escala con la superficie
  const k = Math.sqrt(s / MAX);
  const lw = W * k, lh = H * k;
  const lx = CX - lw / 2, ly = CY - lh / 2;
  const f = Math.sqrt(FOS);
  const fw = lw * f, fh = lh * f;
  const fx = CX - fw / 2, fy = CY - fh / 2;
  const d = reduced ? 0 : 0.6;
  const ease = 'expo.out';
  gsap.to(plan.lot, { attr: { x: lx, y: ly, width: lw, height: lh }, duration: d, ease, overwrite: 'auto' });
  gsap.to(plan.fos, { attr: { x: fx, y: fy, width: fw, height: fh }, duration: d, ease, overwrite: 'auto' });
  gsap.to(plan.tagLot, { attr: { x: lx + 10, y: ly + 20 }, duration: d, ease, overwrite: 'auto' });
  gsap.to(plan.tagFos, { attr: { x: fx + 10, y: fy + 20 }, duration: d, ease, overwrite: 'auto' });

  volume.setArea(s);

  clearTimeout(liveTimer);
  liveTimer = setTimeout(() => {
    out.live.textContent = `Con ${nf.format(s)} m² de lote: huella máxima ${nf.format(fos)} m², superficie construible ${nf.format(fot)} m².`;
  }, 500);
}
range.addEventListener('input', updateCalc);
updateCalc();

/* ---------- WhatsApp ---------- */
const wa = $('[data-wa]');
if (CONFIG.whatsappNumber) {
  const text = encodeURIComponent(CONFIG.whatsappMessage);
  wa.href = `https://wa.me/${CONFIG.whatsappNumber}?text=${text}`;
  wa.target = '_blank';
  wa.rel = 'noopener';
}

/* ---------- formulario ---------- */
const form = $('[data-form]');
const status = $('[data-form-status]');
const submit = $('[data-submit]');
const submitLabel = $('[data-submit-label]');
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function setError(input, msg) {
  const err = input.parentElement.querySelector('[data-err]');
  input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  if (err) err.textContent = msg || '';
}
function validate() {
  const nombre = form.elements.nombre;
  const email = form.elements.email;
  let firstInvalid = null;
  if (!nombre.value.trim()) { setError(nombre, 'Ingresá tu nombre y apellido.'); firstInvalid ??= nombre; } else setError(nombre, '');
  if (!emailRe.test(email.value.trim())) { setError(email, 'Ingresá un correo válido, por ejemplo nombre@empresa.com.'); firstInvalid ??= email; } else setError(email, '');
  return firstInvalid;
}
// Aviso antes de salir si el formulario tiene datos sin enviar
let formDirty = false;
form.addEventListener('input', () => { formDirty = true; });
window.addEventListener('beforeunload', (e) => {
  if (formDirty) { e.preventDefault(); e.returnValue = ''; }
});

['nombre', 'email'].forEach((n) => form.elements[n].addEventListener('blur', () => {
  if (form.elements[n].getAttribute('aria-invalid') === 'true') validate();
}));

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  status.classList.remove('is-error');
  const invalid = validate();
  if (invalid) { invalid.focus(); return; }
  if (form.elements._honey.value) return;

  submit.disabled = true;
  submitLabel.textContent = 'Enviando…';
  status.textContent = '';
  const data = Object.fromEntries(new FormData(form));
  try {
    const res = await fetch(CONFIG.formEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(data),
    });
    const result = await res.json().catch(() => ({}));
    if (!res.ok || !result.success) throw new Error(result.message || String(res.status));
    form.reset();
    formDirty = false;
    status.textContent = '¡Gracias! Recibimos tu consulta y te vamos a contactar a la brevedad.';
    submitLabel.textContent = 'Enviado';
  } catch (error) {
    console.error('No se pudo enviar la consulta:', error);
    status.classList.add('is-error');
    status.textContent = 'No pudimos enviar la consulta. Probá de nuevo en unos minutos o escribinos por WhatsApp.';
    submitLabel.textContent = 'Solicitar información';
  } finally {
    submit.disabled = false;
  }
});

/* ---------- mapa: se carga al acercarse ---------- */
const mapEl = $('#map');
const mapIO = new IntersectionObserver(async ([entry]) => {
  if (!entry.isIntersecting) return;
  mapIO.disconnect();
  const { initMap } = await import('./map.js');
  initMap(mapEl, { reduced });
}, { rootMargin: '600px 0px' });
mapIO.observe(mapEl);

/* =========================================================
   MOVIMIENTO
   ========================================================= */
if (!reduced) {
  // Hero: el contenido se aleja al scrollear
  gsap.to('.hs__content', {
    yPercent: -12, opacity: 0.2, ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
  });

  // Reveals: IntersectionObserver también detecta saltos directos (anclas, deep links)
  let queue = [];
  let flushing = false;
  const flush = () => {
    gsap.to(queue, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, overwrite: true });
    queue = [];
    flushing = false;
  };
  const revealIO = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      revealIO.unobserve(entry.target);
      queue.push(entry.target);
    });
    if (queue.length && !flushing) { flushing = true; requestAnimationFrame(flush); }
  }, { rootMargin: '0px 0px -8% 0px' });
  $$('[data-reveal]').forEach((el) => revealIO.observe(el));

  // Statement palabra por palabra
  $$('[data-words]').forEach((el) => {
    el.setAttribute('aria-label', el.textContent.trim());
    el.innerHTML = el.textContent.trim().split(/\s+/).map((w) => `<span class="w" aria-hidden="true">${w}</span>`).join(' ');
    gsap.fromTo(el.querySelectorAll('.w'), { opacity: 0.14 }, {
      opacity: 1, stagger: 0.1, ease: 'none',
      scrollTrigger: { trigger: el, start: 'top 80%', end: 'bottom 45%', scrub: true },
    });
  });

  // Parallax de fondos (5–15%)
  $$('[data-parallax-bg]').forEach((el) => {
    gsap.fromTo(el, { yPercent: -6 }, {
      yPercent: 6, ease: 'none',
      scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
    });
  });
  $$('[data-parallax-img]').forEach((img) => {
    gsap.fromTo(img, { yPercent: -10 }, {
      yPercent: 0, ease: 'none',
      scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
    });
  });

  // Contadores
  $$('[data-count]').forEach((el) => {
    const end = Number(el.dataset.count);
    const obj = { v: 0 };
    el.textContent = '0';
    gsap.to(obj, {
      v: end, duration: 2.2, ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 85%', once: true },
      onUpdate: () => { el.innerHTML = metricHTML(Math.round(obj.v / 100) * 100); },
      onComplete: () => { el.innerHTML = metricHTML(end); },
    });
  });

  // Barras
  gsap.from('[data-bar]', {
    scaleY: 0, duration: 1.4, ease: 'expo.out', stagger: 0.15,
    scrollTrigger: { trigger: '.bars', start: 'top 80%', once: true },
  });

  // Línea de plazos
  gsap.from('[data-timeline-line]', {
    scaleX: window.innerWidth > 700 ? 0 : 1, scaleY: window.innerWidth > 700 ? 1 : 0, ease: 'none',
    scrollTrigger: { trigger: '[data-timeline]', start: 'top 75%', end: 'bottom 55%', scrub: true },
  });
  gsap.from('.timeline__step', {
    opacity: 0, y: 20, stagger: 0.18, duration: 1, ease: 'expo.out',
    scrollTrigger: { trigger: '[data-timeline]', start: 'top 75%', once: true },
  });

  // Planta del lote: dibujo del contorno
  gsap.from('[data-plan-lot]', {
    strokeDashoffset: 1, duration: 1.6, ease: 'power2.out',
    scrollTrigger: { trigger: '[data-plan]', start: 'top 80%', once: true },
  });
  gsap.from('[data-plan-fos]', {
    opacity: 0, scale: 0.6, transformOrigin: '50% 50%', duration: 1.2, delay: 0.3, ease: 'expo.out',
    scrollTrigger: { trigger: '[data-plan]', start: 'top 80%', once: true },
  });

  // Palabra gigante del footer
  gsap.from('.footer__word', {
    yPercent: 40, ease: 'none',
    scrollTrigger: { trigger: '.footer', start: 'top bottom', end: 'bottom bottom', scrub: true },
  });
}

document.documentElement.classList.add('motion-ready');
window.addEventListener('load', () => ScrollTrigger.refresh());
document.fonts?.ready.then(() => ScrollTrigger.refresh());
