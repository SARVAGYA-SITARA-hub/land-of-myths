// Interactive HTML5 Canvas atmosphere — shifts particle physics and hue per novel.

let canvas, ctx;
let particles = [];
let world = 'site';
let pointer = { x: 0.5, y: 0.5 };
let rafId = null;

const PALETTES = {
  site:         { colors: ['#e7c985', '#c9a45c', '#7f9fbf'], mode: 'stars' },
  chronicles:   { colors: ['#ebd094', '#c8a35a', '#f6e4bc'], mode: 'embers' },
  atth:         { colors: ['#b4cde6', '#7f9fbf', '#e0eefc'], mode: 'threads' },
  killerpetals: { colors: ['#c2465e', '#e78194', '#8f2238'], mode: 'petals' },
  alettertogod: { colors: ['#8fa4bd', '#c2d2e3', '#5c7089'], mode: 'rain' },
  childofthemoon: { colors: ['#d6e4ff', '#9cb4e8', '#b89cff'], mode: 'stars' }
};

function makeParticle(w, h) {
  const pal = PALETTES[world] || PALETTES.site;
  const color = pal.colors[Math.floor(Math.random() * pal.colors.length)];
  return {
    x: Math.random() * w,
    y: Math.random() * h,
    r: pal.mode === 'petals' ? 3.2 + Math.random() * 4.2
      : pal.mode === 'embers' ? 1.4 + Math.random() * 2.4
      : 1.0 + Math.random() * 2.0,
    vx: pal.mode === 'rain' ? -0.32
      : (Math.random() - 0.5) * (pal.mode === 'petals' ? 0.45 : 0.18),
    vy: pal.mode === 'embers' ? -(0.22 + Math.random() * 0.42)
      : pal.mode === 'petals' ? (0.30 + Math.random() * 0.48)
      : pal.mode === 'rain' ? (1.1 + Math.random() * 0.9)
      : (Math.random() - 0.5) * 0.14,
    alpha: 0.28 + Math.random() * 0.56,
    phase: Math.random() * Math.PI * 2,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.025,
    color
  };
}

function resize() {
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const count = Math.min(85, Math.max(36, Math.floor((window.innerWidth * window.innerHeight) / 22000)));
  particles = Array.from({ length: count }, () => makeParticle(window.innerWidth, window.innerHeight));
}

function draw() {
  const mot = document.documentElement.getAttribute('data-motion') || 'full';
  const w = window.innerWidth;
  const h = window.innerHeight;
  ctx.clearRect(0, 0, w, h);

  const pal = PALETTES[world] || PALETTES.site;
  const px = (pointer.x - 0.5) * 14;
  const py = (pointer.y - 0.5) * 14;

  const t = performance.now() * 0.001;
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (mot === 'full') {
      const sway = (pal.mode === 'embers' || pal.mode === 'petals')
        ? Math.sin(t * 1.2 + p.phase) * 0.25
        : 0;
      p.x += p.vx + sway;
      p.y += p.vy;
      p.rot += p.vrot;
      if (p.x < -20) p.x = w + 20;
      if (p.x > w + 20) p.x = -20;
      if (p.y < -20) p.y = h + 20;
      if (p.y > h + 20) p.y = -20;
    }

    const dx = p.x + px * (p.r * 0.45);
    const dy = p.y + py * (p.r * 0.45);
    const twinkle = mot === 'full' ? (0.82 + 0.18 * Math.sin(t * 1.6 + p.phase)) : 1;

    ctx.save();
    ctx.globalAlpha = p.alpha * twinkle;
    ctx.fillStyle = p.color;
    ctx.strokeStyle = p.color;

    if (pal.mode === 'petals') {
      ctx.translate(dx, dy);
      ctx.rotate(p.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * 1.45, p.r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (pal.mode === 'rain') {
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(dx - 2.4, dy + 13);
      ctx.stroke();
    } else {
      ctx.shadowColor = p.color;
      ctx.shadowBlur = pal.mode === 'embers' ? 10 : 6;
      ctx.beginPath();
      ctx.arc(dx, dy, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Subtle constellation lines in site / atth mode
  if (pal.mode === 'stars' || pal.mode === 'threads') {
    ctx.lineWidth = 0.6;
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const a = particles[i];
        const b = particles[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < 115) {
          ctx.globalAlpha = (1 - dist / 115) * 0.12;
          ctx.strokeStyle = a.color;
          ctx.beginPath();
          ctx.moveTo(a.x + px * (a.r * 0.4), a.y + py * (a.r * 0.4));
          ctx.lineTo(b.x + px * (b.r * 0.4), b.y + py * (b.r * 0.4));
          ctx.stroke();
        }
      }
    }
  }

  if (mot !== 'off') {
    rafId = requestAnimationFrame(draw);
  }
}

export function setCanvasWorld(nextWorld) {
  if (world === nextWorld) return;
  world = nextWorld || 'site';
  if (canvas) resize();
}

export function initSkyCanvas() {
  canvas = document.getElementById('skyCanvas');
  if (!canvas) return;
  ctx = canvas.getContext('2d');
  resize();
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', e => {
    pointer.x = e.clientX / Math.max(1, window.innerWidth);
    pointer.y = e.clientY / Math.max(1, window.innerHeight);
  }, { passive: true });

  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(draw);
}
