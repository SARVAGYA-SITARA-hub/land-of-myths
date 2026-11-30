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
  alettertogod: { colors: ['#8fa4bd', '#c2d2e3', '#5c7089'], mode: 'rain' }
};

function makeParticle(w, h) {
  const pal = PALETTES[world] || PALETTES.site;
  const color = pal.colors[Math.floor(Math.random() * pal.colors.length)];
  return {
    x: Math.random() * w,
    y: Math.random() * h,
    r: pal.mode === 'petals' ? 2.5 + Math.random() * 3.5 : 0.8 + Math.random() * 1.8,
    vx: (Math.random() - 0.5) * (pal.mode === 'petals' ? 0.35 : 0.14),
    vy: pal.mode === 'embers' ? -(0.12 + Math.random() * 0.32)
      : pal.mode === 'petals' ? (0.22 + Math.random() * 0.42)
      : pal.mode === 'rain' ? (0.45 + Math.random() * 0.55)
      : (Math.random() - 0.5) * 0.12,
    alpha: 0.16 + Math.random() * 0.48,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.02,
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

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (mot === 'full') {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vrot;
      if (p.x < -20) p.x = w + 20;
      if (p.x > w + 20) p.x = -20;
      if (p.y < -20) p.y = h + 20;
      if (p.y > h + 20) p.y = -20;
    }

    const dx = p.x + px * (p.r * 0.4);
    const dy = p.y + py * (p.r * 0.4);

    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.strokeStyle = p.color;

    if (pal.mode === 'petals') {
      ctx.translate(dx, dy);
      ctx.rotate(p.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r * 1.4, p.r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (pal.mode === 'rain') {
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(dx - 1.5, dy + 9);
      ctx.stroke();
    } else {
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
