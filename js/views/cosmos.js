// Cosmos & Orbital Satellite Viewpoint — Interactive 4-World Orrery & Satellite Recon Feed.

import { esc } from '../components.js';
import { setWorldTheme, setBreadcrumbs, highlightRail, registerRouteCleanup } from '../router.js';

const WORLDS = [
  {
    key: 'chronicles',
    satId: 'SAT-01 · ARCHIVE EYE',
    worldName: 'Eldoris (Nine Realms)',
    bookTitle: 'Chronicles',
    orbitRadius: 0.23,
    orbitSpeed: 0.18,
    phase: 0.4,
    coreColor: '#c8a35a',
    rimColor: '#ebd094',
    bandColor: 'rgba(235, 208, 148, 0.24)',
    darkColor: '#1b1408',
    altitude: '540 km · Provisional Fog Orbit',
    powerSystem: 'Mythology, Rumor & EDIT',
    telemetry: 'Fog Phenomenology: ACTIVE · Karmic Flux: HIGH',
    summary: 'A continent under editorial review. Rumours plant weight in the air; provisional Fog zones flicker across kingdoms.',
    beacons: [
      { label: 'Nazarana Kingdom', slug: 'nazarana-kingdom', lat: 0.18, lon: 0.5, note: 'Merchant-governed trade heartland (Darjan, Tilmis, Somalis).' },
      { label: 'Aurorion Empire', slug: 'aurorion-empire', lat: -0.25, lon: 1.8, note: 'Northern imperial seat forged from the ancient Land of Sama.' },
      { label: 'Parshara Kingdom', slug: 'parshara-kingdom', lat: 0.35, lon: 3.1, note: 'Central kingdom under sanctions and diplomatic tension.' },
      { label: 'Dahan Sultanate', slug: 'dahan-sultanate', lat: -0.32, lon: 4.5, note: 'Arid south-western sultanate along the crescent frontier.' },
      { label: 'The Editors\' Signal', slug: 'the-editors', lat: 0.05, lon: 5.4, note: 'Anomalous manuscript-review distortion above the 9th Realm.' }
    ]
  },
  {
    key: 'atth',
    satId: 'SAT-02 · FATE-WEAVER',
    worldName: 'Versalis & The Continent',
    bookTitle: 'Against the Heavens',
    orbitRadius: 0.34,
    orbitSpeed: 0.13,
    phase: 2.1,
    coreColor: '#5c8ec9',
    rimColor: '#b4cde6',
    bandColor: 'rgba(180, 205, 230, 0.22)',
    darkColor: '#091424',
    altitude: '680 km · Qi Meridian Orbit',
    powerSystem: 'Qi Cycle & Threads of Fate',
    telemetry: 'Heaven-Earth Qi Return: NOMINAL · Fate Density: ELEVATED',
    summary: 'Two heirs walk opposite paths across a vast continent of seventeen families, royal courts, and intersecting lines of consequence.',
    beacons: [
      { label: 'Republic of Versalis', slug: 'republic-of-versalis', lat: 0.15, lon: 0.9, note: 'Five-governor republic housing the Wilhelmshire estate.' },
      { label: 'The Continent Survey', slug: 'the-continent', lat: -0.18, lon: 2.5, note: 'Broad continental expanse including the Central Kingdom & Altos.' },
      { label: 'Threads of Fate Node', slug: 'threads-of-fate', lat: 0.32, lon: 4.1, note: 'High-density causal convergence observed near Zhen Shuri.' },
      { label: 'Qi & The Cycle', slug: 'qi-and-the-cycle', lat: -0.28, lon: 5.3, note: 'Heaven-to-Earth energy circulation peak.' }
    ]
  },
  {
    key: 'killerpetals',
    satId: 'SAT-03 · CRIMSON LENS',
    worldName: 'Asherforth & Estmark Sea',
    bookTitle: 'Killer Petals',
    orbitRadius: 0.44,
    orbitSpeed: 0.10,
    phase: 3.9,
    coreColor: '#a8324a',
    rimColor: '#e78194',
    bandColor: 'rgba(231, 129, 148, 0.22)',
    darkColor: '#1f070e',
    altitude: '410 km · Low Maritime Orbit',
    powerSystem: 'Blood Bargain & The Rose',
    telemetry: 'Subterranean Echo: THE DOME · Sea Route Warning: BLACK CATS',
    summary: 'A kingdom of stone, an underground altar, and the cold Estmark Sea where a blood-fed rose blooms with every kill.',
    beacons: [
      { label: 'Asherforth', slug: 'asherforth', lat: 0.22, lon: 0.7, note: 'Capital kingdom of the fallen Royal House of Asherforth.' },
      { label: 'The Dome', slug: 'the-dome', lat: -0.25, lon: 2.2, note: 'Subterranean temple with spiralling stairways where Santino woke.' },
      { label: 'Estmark Sea', slug: 'the-world', lat: 0.10, lon: 3.8, note: 'Open waters patrolled by Capitan Ostrand\'s fishing vessel.' },
      { label: 'Black Cats Route', slug: 'the-black-cats', lat: -0.15, lon: 5.1, note: 'Maritime hazard zone; crews turn back on sighting.' }
    ]
  },
  {
    key: 'alettertogod',
    satId: 'SAT-04 · QUIET ORBIT',
    worldName: 'Earth · August 2034',
    bookTitle: 'A Letter to God',
    orbitRadius: 0.54,
    orbitSpeed: 0.08,
    phase: 5.2,
    coreColor: '#7b90a8',
    rimColor: '#c2d2e3',
    bandColor: 'rgba(194, 210, 227, 0.20)',
    darkColor: '#0c1118',
    altitude: '35,786 km · Silent Geostationary',
    powerSystem: 'None (Near-Future Realism)',
    telemetry: 'Date: 14 AUG 2034 · Door Status: SHUT · Radio: SILENT',
    summary: 'A quiet near-future Earth where nothing supernatural intervenes—only morning tea, AirPods, and an unopened letterbox.',
    beacons: [
      { label: 'Nakshatra\'s Street', slug: 'nakshatra', lat: 0.12, lon: 1.2, note: 'A closed front door, warm tea, and an untouched letterbox.' },
      { label: 'The World of 2034', slug: 'the-world-of-2034', lat: -0.14, lon: 3.6, note: 'Thursday, 14 August 2034. Quiet urban routine.' }
    ]
  }
];

let cosmosRaf = null;

export function renderCosmos(initialWorld = '') {
  if (cosmosRaf) { cancelAnimationFrame(cosmosRaf); cosmosRaf = null; }

  let mode = initialWorld && WORLDS.some(w => w.key === initialWorld) ? 'satellite' : 'orrery';
  let activeKey = mode === 'satellite' ? initialWorld : 'chronicles';
  let spectrum = 'optical'; // 'optical' | 'aether' | 'thermal'
  let spinning = true;
  let zoom = 1;
  let rotOffset = 0;
  let tilt = 0.22;
  let selectedBeacon = null;

  const activeWorld = () => WORLDS.find(w => w.key === activeKey) || WORLDS[0];

  setWorldTheme(mode === 'satellite' ? activeKey : 'site');
  highlightRail('cosmos');
  setBreadcrumbs([
    { label: 'Land of Myths', href: '#/' },
    { label: 'Cosmos & Satellites' }
  ]);
  document.title = 'Cosmos & Satellites — Land of Myths';

  const main = document.getElementById('appMain');
  main.innerHTML = `
    <div class="wrap cosmos-wrap">
      <div class="cosmos-head">
        <div>
          <div class="eyebrow">Orbital Observatory</div>
          <h1 class="display" style="font-size:clamp(1.8rem,3.4vw,2.6rem);margin:0 0 6px">Cosmos &amp; Satellite Viewpoint</h1>
          <p class="lede" style="margin:0">Four worlds in isolated orbits. Lock onto any satellite to scan surface beacons, shift spectrums, and inspect lore.</p>
        </div>
        <div class="cosmos-mode-bar">
          <button type="button" class="pill-btn${mode === 'orrery' ? ' on' : ''}" id="cosModeOrrery">✦ Full Cosmos</button>
          <button type="button" class="pill-btn${mode === 'satellite' ? ' on' : ''}" id="cosModeSat">⌖ Satellite Feed</button>
          <a class="pill-btn" href="#/atlas">🗺 2D Atlas</a>
        </div>
      </div>

      <div class="cosmos-sat-strip" id="cosSatStrip">
        ${WORLDS.map(w => `
          <button type="button" class="cosmos-sat-pill${mode === 'satellite' && w.key === activeKey ? ' on' : ''}" data-sat-world="${w.key}" style="--sat-c:${w.rimColor}">
            <span class="sat-dot"></span>
            <span>
              <small>${esc(w.satId)}</small>
              <strong>${esc(w.bookTitle)}</strong>
            </span>
          </button>
        `).join('')}
      </div>

      <div class="cosmos-stage panel">
        <canvas id="cosmosCanvas" class="cosmos-canvas"></canvas>

        <div class="cosmos-reticle" id="cosReticle" hidden>
          <div class="reticle-corner tl"></div><div class="reticle-corner tr"></div>
          <div class="reticle-corner bl"></div><div class="reticle-corner br"></div>
        </div>

        <div class="cosmos-hud-top">
          <span class="badge" id="cosHudSat">ORBITAL OVERVIEW · 4 ISOLATED WORLDS</span>
          <span class="cosmos-telemetry" id="cosHudTel">Select any world orb or satellite above to enter orbital view</span>
        </div>

        <div class="cosmos-hud-controls" id="cosControls" hidden>
          <div class="seg" id="cosSpecSeg" role="group" aria-label="Satellite spectrum">
            <button type="button" class="on" data-spec="optical">Optical</button>
            <button type="button" data-spec="aether">Aether / Qi</button>
            <button type="button" data-spec="thermal">Fog / Heat</button>
          </div>
          <button type="button" class="btn-sm ghost" id="cosSpinBtn">⏸ Pause Orbit</button>
          <button type="button" class="btn-sm ghost" id="cosZoomIn">+</button>
          <button type="button" class="btn-sm ghost" id="cosZoomOut">−</button>
        </div>

        <div class="cosmos-pins-layer" id="cosPins"></div>
      </div>

      <div class="panel cosmos-dossier" id="cosDossier"></div>
    </div>
  `;

  const canvas = document.getElementById('cosmosCanvas');
  const ctx = canvas.getContext('2d');
  const pinsLayer = document.getElementById('cosPins');
  const dossierEl = document.getElementById('cosDossier');
  const hudSat = document.getElementById('cosHudSat');
  const hudTel = document.getElementById('cosHudTel');
  const controlsEl = document.getElementById('cosControls');
  const reticleEl = document.getElementById('cosReticle');

  // Static starfield for the cosmos backdrop
  const stars = Array.from({ length: 140 }, () => ({
    x: Math.random(), y: Math.random(),
    r: 0.5 + Math.random() * 1.4,
    a: 0.2 + Math.random() * 0.65
  }));

  let worldHitboxes = [];
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  function updateUI() {
    const w = activeWorld();
    document.getElementById('cosModeOrrery')?.classList.toggle('on', mode === 'orrery');
    document.getElementById('cosModeSat')?.classList.toggle('on', mode === 'satellite');
    document.querySelectorAll('[data-sat-world]').forEach(b => {
      b.classList.toggle('on', mode === 'satellite' && b.getAttribute('data-sat-world') === activeKey);
    });
    if (controlsEl) controlsEl.hidden = mode !== 'satellite';
    if (reticleEl) reticleEl.hidden = mode !== 'satellite';

    if (mode === 'orrery') {
      setWorldTheme('site');
      if (hudSat) hudSat.textContent = 'COSMOS ORRERY · 4 ISOLATED POWER SYSTEMS';
      if (hudTel) hudTel.textContent = 'Click any orbiting world to lock its satellite camera';
      pinsLayer.innerHTML = '';
      dossierEl.innerHTML = `
        <div class="cosmos-dos-grid">
          ${WORLDS.map(item => `
            <button type="button" class="cosmos-mini-card" data-jump-world="${item.key}">
              <span class="sat-dot" style="background:${item.rimColor};box-shadow:0 0 10px ${item.rimColor}"></span>
              <div>
                <strong>${esc(item.worldName)}</strong>
                <small>${esc(item.satId)} · ${esc(item.powerSystem)}</small>
              </div>
              <span class="cosmos-go">View →</span>
            </button>
          `).join('')}
        </div>
      `;
      dossierEl.querySelectorAll('[data-jump-world]').forEach(btn => {
        btn.addEventListener('click', () => {
          activeKey = btn.getAttribute('data-jump-world');
          mode = 'satellite';
          selectedBeacon = activeWorld().beacons[0] || null;
          updateUI();
        });
      });
    } else {
      setWorldTheme(w.key);
      if (hudSat) hudSat.textContent = `${w.satId} · ${w.altitude}`;
      if (hudTel) hudTel.textContent = `${w.telemetry} · Spectrum: ${spectrum.toUpperCase()}`;
      const b = selectedBeacon || w.beacons[0];
      dossierEl.innerHTML = `
        <div class="cosmos-dos-sat">
          <div>
            <div class="eyebrow" style="margin-bottom:4px">${esc(w.worldName)} · ${esc(w.bookTitle)}</div>
            <h2 style="font-family:var(--font-serif);font-weight:400;margin:0 0 6px;font-size:1.35rem">
              ${b ? esc(b.label) : esc(w.worldName)}
            </h2>
            <p style="margin:0;color:var(--dim);font-size:.9rem;line-height:1.55">
              ${b ? esc(b.note) : esc(w.summary)}
            </p>
            <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;font-size:.76rem;color:var(--accent-2)">
              <span>Power System: ${esc(w.powerSystem)}</span>
              <span>·</span>
              <span>Drag globe to rotate · Click surface beacons to scan</span>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            ${b ? `<a class="btn-sm primary" href="#/lore/${esc(w.key)}/${esc(b.slug)}">Open Lore Dossier →</a>` : ''}
            <a class="btn-sm ghost" href="#/book/${esc(w.key)}">Open ${esc(w.bookTitle)}</a>
          </div>
        </div>
      `;
    }
  }

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(320, Math.floor(rect.width * dpr));
    canvas.height = Math.max(360, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawOrrery(w, h, t) {
    const cx = w * 0.5;
    const cy = h * 0.52;
    const base = Math.min(w, h);

    // Central Mythic Sigil Sun
    const sunGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, base * 0.09);
    sunGrad.addColorStop(0, '#fff4d4');
    sunGrad.addColorStop(0.35, '#c9a45c');
    sunGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, base * 0.09, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(231,201,133,0.75)';
    ctx.font = '600 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LAND OF MYTHS', cx, cy + base * 0.085);

    worldHitboxes = [];
    WORLDS.forEach(item => {
      const rx = base * item.orbitRadius * 1.18;
      const ry = base * item.orbitRadius * 0.62;

      // Isolated orbital ring
      ctx.strokeStyle = 'rgba(255,255,255,0.11)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const ang = item.phase + t * item.orbitSpeed;
      const px = cx + Math.cos(ang) * rx;
      const py = cy + Math.sin(ang) * ry;
      const pr = Math.max(15, base * 0.042);

      // Planet glow + sphere
      const g = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.3, pr * 0.15, px, py, pr * 1.5);
      g.addColorStop(0, item.rimColor);
      g.addColorStop(0.55, item.coreColor);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, pr * 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = item.coreColor;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();

      // Tiny orbiting satellite around each world
      const satAng = t * 1.4 + item.phase;
      const sx = px + Math.cos(satAng) * (pr * 1.55);
      const sy = py + Math.sin(satAng) * (pr * 0.85);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx - 2.5, sy - 1.5, 5, 3);
      ctx.strokeStyle = item.rimColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx - 6, sy);
      ctx.lineTo(sx + 6, sy);
      ctx.stroke();

      // Label
      ctx.fillStyle = '#ede7db';
      ctx.font = '600 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.bookTitle, px, py + pr + 16);

      worldHitboxes.push({ key: item.key, x: px, y: py, r: pr * 1.8 });
    });
  }

  function drawSatellite(w, h, t) {
    const item = activeWorld();
    if (spinning && !dragging) rotOffset += 0.0045;

    const cx = w * 0.5;
    const cy = h * 0.52;
    const R = Math.min(w, h) * 0.31 * zoom;

    // Atmosphere halo
    const halo = ctx.createRadialGradient(cx, cy, R * 0.85, cx, cy, R * 1.38);
    const haloCol = spectrum === 'aether' ? '#7fd4ff' : spectrum === 'thermal' ? '#ff9d5c' : item.rimColor;
    halo.addColorStop(0, haloCol + '55');
    halo.addColorStop(0.6, item.coreColor + '22');
    halo.addColorStop(1, 'transparent');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.38, 0, Math.PI * 2);
    ctx.fill();

    // Planet sphere clip
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();

    const sphereGrad = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.3, R * 0.1, cx, cy, R * 1.1);
    if (spectrum === 'thermal') {
      sphereGrad.addColorStop(0, '#ffb067');
      sphereGrad.addColorStop(0.55, '#8f2938');
      sphereGrad.addColorStop(1, '#12070d');
    } else if (spectrum === 'aether') {
      sphereGrad.addColorStop(0, '#bde8ff');
      sphereGrad.addColorStop(0.55, '#2b588c');
      sphereGrad.addColorStop(1, '#071224');
    } else {
      sphereGrad.addColorStop(0, item.rimColor);
      sphereGrad.addColorStop(0.55, item.coreColor);
      sphereGrad.addColorStop(1, item.darkColor);
    }
    ctx.fillStyle = sphereGrad;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

    // Atmospheric bands / continent contours
    ctx.fillStyle = item.bandColor;
    for (let i = -3; i <= 3; i++) {
      const yOff = i * (R * 0.24) + Math.sin(rotOffset * 1.5 + i) * 6;
      const bw = Math.sqrt(Math.max(0, R * R - yOff * yOff)) * 2;
      ctx.beginPath();
      ctx.ellipse(cx + Math.sin(rotOffset + i * 1.1) * R * 0.22, cy + yOff, bw * 0.42, R * 0.08, 0.08, 0, Math.PI * 2);
      ctx.fill();
    }

    // Latitude / Longitude orbital scan grid
    ctx.strokeStyle = spectrum === 'aether' ? 'rgba(180, 235, 255, 0.22)' : 'rgba(255, 255, 255, 0.13)';
    ctx.lineWidth = 1;
    for (let lat = -2; lat <= 2; lat++) {
      const y = cy + (lat * 0.34) * R;
      const rx = Math.sqrt(Math.max(0, R * R - (lat * 0.34 * R) ** 2));
      ctx.beginPath();
      ctx.ellipse(cx, y, rx, rx * 0.18 * Math.abs(tilt + 0.35), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let lon = 0; lon < 6; lon++) {
      const a = rotOffset + (lon * Math.PI) / 3;
      const rx = Math.abs(Math.cos(a)) * R;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(2, rx), R, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Radar sweep beam
    const sweepY = cy - R + ((t * 55) % (R * 2));
    const swGrad = ctx.createLinearGradient(cx, sweepY - 18, cx, sweepY + 4);
    swGrad.addColorStop(0, 'transparent');
    swGrad.addColorStop(1, haloCol + '44');
    ctx.fillStyle = swGrad;
    ctx.fillRect(cx - R, sweepY - 18, R * 2, 22);

    ctx.restore();

    // Rim stroke
    ctx.strokeStyle = haloCol + '88';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();

    // Project surface beacons onto visible hemisphere
    const pinsHtml = [];
    item.beacons.forEach((b, idx) => {
      const lon = b.lon + rotOffset;
      const z = Math.cos(lon) * Math.cos(b.lat);
      if (z > 0.05) {
        const bx = cx + Math.sin(lon) * Math.cos(b.lat) * R;
        const by = cy - Math.sin(b.lat + tilt * 0.35) * R;
        const isSel = selectedBeacon && selectedBeacon.slug === b.slug;
        pinsHtml.push(`
          <button type="button" class="cosmos-pin${isSel ? ' on' : ''}" data-beacon-idx="${idx}"
                  style="left:${bx.toFixed(1)}px;top:${by.toFixed(1)}px;opacity:${Math.min(1, z + 0.35).toFixed(2)}">
            <span class="cpin-dot"></span>
            <span class="cpin-lbl">${esc(b.label)}</span>
          </button>
        `);
      }
    });
    pinsLayer.innerHTML = pinsHtml.join('');
    pinsLayer.querySelectorAll('[data-beacon-idx]').forEach(btn => {
      btn.addEventListener('click', ev => {
        ev.stopPropagation();
        const idx = Number(btn.getAttribute('data-beacon-idx'));
        selectedBeacon = item.beacons[idx] || null;
        updateUI();
      });
    });
  }

  function frame() {
    if (!document.getElementById('cosmosCanvas')) { cosmosRaf = null; return; }
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const t = performance.now() * 0.001;

    ctx.clearRect(0, 0, w, h);

    // Deep space stars
    for (const s of stars) {
      ctx.fillStyle = `rgba(235, 232, 225, ${s.a})`;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (mode === 'orrery') drawOrrery(w, h, t);
    else drawSatellite(w, h, t);

    cosmosRaf = requestAnimationFrame(frame);
  }

  resizeCanvas();
  updateUI();
  cosmosRaf = requestAnimationFrame(frame);

  // Events
  window.addEventListener('resize', resizeCanvas);
  document.getElementById('cosModeOrrery')?.addEventListener('click', () => { mode = 'orrery'; updateUI(); });
  document.getElementById('cosModeSat')?.addEventListener('click', () => {
    mode = 'satellite';
    if (!selectedBeacon) selectedBeacon = activeWorld().beacons[0] || null;
    updateUI();
  });
  document.querySelectorAll('[data-sat-world]').forEach(btn => {
    btn.addEventListener('click', () => {
      activeKey = btn.getAttribute('data-sat-world');
      mode = 'satellite';
      selectedBeacon = activeWorld().beacons[0] || null;
      updateUI();
    });
  });

  document.getElementById('cosSpecSeg')?.addEventListener('click', e => {
    const b = e.target.closest('[data-spec]');
    if (!b) return;
    spectrum = b.getAttribute('data-spec');
    document.querySelectorAll('#cosSpecSeg button').forEach(x => x.classList.toggle('on', x === b));
    updateUI();
  });

  document.getElementById('cosSpinBtn')?.addEventListener('click', e => {
    spinning = !spinning;
    e.currentTarget.textContent = spinning ? '⏸ Pause Orbit' : '▶ Resume Orbit';
  });
  document.getElementById('cosZoomIn')?.addEventListener('click', () => { zoom = Math.min(1.45, zoom + 0.12); });
  document.getElementById('cosZoomOut')?.addEventListener('click', () => { zoom = Math.max(0.75, zoom - 0.12); });

  canvas.addEventListener('pointerdown', e => {
    if (mode === 'orrery') {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const hit = worldHitboxes.find(hb => Math.hypot(mx - hb.x, my - hb.y) <= hb.r);
      if (hit) {
        activeKey = hit.key;
        mode = 'satellite';
        selectedBeacon = activeWorld().beacons[0] || null;
        updateUI();
      }
      return;
    }
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  });
  const onMove = e => {
    if (!dragging || mode !== 'satellite') return;
    rotOffset += (e.clientX - lastX) * 0.008;
    tilt = Math.max(-0.5, Math.min(0.6, tilt + (e.clientY - lastY) * 0.004));
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onUp = () => { dragging = false; };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  registerRouteCleanup(() => {
    if (cosmosRaf) { cancelAnimationFrame(cosmosRaf); cosmosRaf = null; }
    window.removeEventListener('resize', resizeCanvas);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
  });
}
