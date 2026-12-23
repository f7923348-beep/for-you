(() => {
  'use strict';

  const canvas = document.getElementById('sunflower-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: false });

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, vw < 640 ? 1.25 : 1.5);

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  let stars = [];
  let flowers = [];
  let fireflies = [];
  let pointerX = 0;
  let pointerY = 0;
  let targetPX = 0;
  let targetPY = 0;
  let skyGradient = null;
  let fireflySprite = null;

  // Pre-render one soft golden glow sprite once (avoids 38 radial gradients/frame)
  function createFireflySprite() {
    const s = 48;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const gctx = c.getContext('2d');
    const half = s * 0.5;
    const g = gctx.createRadialGradient(half, half, 0, half, half, half);
    g.addColorStop(0, 'rgba(255, 232, 145, 0.95)');
    g.addColorStop(0.38, 'rgba(255, 176, 0, 0.34)');
    g.addColorStop(1, 'rgba(255, 176, 0, 0)');
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, s, s);
    return c;
  }

  // Pre-render each sunflower head + aura once onto a tiny offscreen sprite
  // so 60 FPS animation uses fast GPU drawImage blits instead of ~480 ellipses/frame.
  function createHeadSprite(headR, petals) {
    const glowR = headR * 1.9;
    const pad = Math.ceil(glowR + 4);
    const size = Math.ceil(pad * 2 * dpr);
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const sctx = c.getContext('2d');
    sctx.scale(dpr, dpr);
    sctx.translate(pad, pad);

    const glow = sctx.createRadialGradient(0, 0, headR * 0.2, 0, 0, glowR);
    glow.addColorStop(0, 'rgba(255, 176, 0, 0.30)');
    glow.addColorStop(0.55, 'rgba(255, 213, 79, 0.08)');
    glow.addColorStop(1, 'rgba(255, 176, 0, 0)');
    sctx.fillStyle = glow;
    sctx.beginPath();
    sctx.arc(0, 0, glowR, 0, Math.PI * 2);
    sctx.fill();

    for (let ring = 0; ring < 2; ring++) {
      const offset = ring === 0 ? 0 : Math.PI / petals;
      const pLen = headR * (ring === 0 ? 0.96 : 0.78);
      const pWid = headR * (ring === 0 ? 0.24 : 0.20);
      sctx.fillStyle = ring === 0 ? '#E89B00' : '#FFD54F';
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * Math.PI * 2 + offset;
        sctx.save();
        sctx.rotate(a);
        sctx.beginPath();
        sctx.ellipse(headR * 0.56, 0, pLen * 0.55, pWid, 0, 0, Math.PI * 2);
        sctx.fill();
        sctx.restore();
      }
    }

    const centerR = headR * 0.44;
    const cGrad = sctx.createRadialGradient(0, -centerR * 0.15, centerR * 0.1, 0, 0, centerR);
    cGrad.addColorStop(0, '#4A3114');
    cGrad.addColorStop(0.7, '#2B1B0B');
    cGrad.addColorStop(1, '#1A1006');
    sctx.fillStyle = cGrad;
    sctx.beginPath();
    sctx.arc(0, 0, centerR, 0, Math.PI * 2);
    sctx.fill();

    sctx.fillStyle = 'rgba(255, 213, 79, 0.42)';
    for (let k = 0; k < 14; k++) {
      const ga = k * 2.39996;
      const gr = Math.sqrt(k / 14) * centerR * 0.78;
      sctx.beginPath();
      sctx.arc(Math.cos(ga) * gr, Math.sin(ga) * gr, Math.max(0.8, headR * 0.032), 0, Math.PI * 2);
      sctx.fill();
    }

    return { canvas: c, logicalSize: pad * 2, half: pad };
  }

  function buildScene() {
    const rand = mulberry32(17012027);
    if (!fireflySprite) fireflySprite = createFireflySprite();

    skyGradient = ctx.createLinearGradient(0, 0, 0, vh);
    skyGradient.addColorStop(0, '#070B1A');
    skyGradient.addColorStop(0.55, '#0F1733');
    skyGradient.addColorStop(0.85, '#131A26');
    skyGradient.addColorStop(1, '#0C0F14');

    stars = [];
    const starCount = vw < 640 ? 48 : 88;
    for (let i = 0; i < starCount; i++) {
      stars.push({
        x: rand() * vw,
        y: rand() * vh * 0.68,
        r: 0.6 + rand() * 1.4,
        phase: rand() * Math.PI * 2,
        speed: 0.6 + rand() * 1.6
      });
    }

    flowers = [];
    const count = vw < 640 ? 9 : 15;
    for (let i = 0; i < count; i++) {
      const layer = i < Math.floor(count * 0.35) ? 0 : (i < Math.floor(count * 0.72) ? 1 : 2);
      const t = (i + 0.5) / count;
      const spreadX = t * vw + (rand() - 0.5) * (vw / count) * 0.7;
      const distCenter = Math.abs((spreadX / vw) - 0.5);
      const stemBase = vh + 14;
      const maxH = vh * (layer === 0 ? 0.24 : layer === 1 ? 0.30 : 0.34);
      const height = maxH * (0.62 + distCenter * 0.75 + rand() * 0.22);
      const headR = (layer === 0 ? 22 : layer === 1 ? 30 : 38) * (vw < 640 ? 0.72 : 1.0) * (0.85 + rand() * 0.35);
      const petals = 14 + Math.floor(rand() * 5);
      flowers.push({
        layer,
        baseX: spreadX,
        baseY: stemBase,
        height,
        headR,
        sprite: createHeadSprite(headR, petals),
        swayPhase: rand() * Math.PI * 2,
        swaySpeed: 0.55 + rand() * 0.45,
        swayAmp: (layer === 0 ? 6 : layer === 1 ? 10 : 14) * (0.7 + rand() * 0.5),
        lean: (rand() - 0.5) * 32,
        alpha: layer === 0 ? 0.34 : layer === 1 ? 0.62 : 0.92
      });
    }
    flowers.sort((a, b) => a.layer - b.layer);

    fireflies = [];
    const ffCount = vw < 640 ? 22 : 38;
    for (let i = 0; i < ffCount; i++) {
      fireflies.push({
        x: rand() * vw,
        y: rand() * vh,
        r: 1.2 + rand() * 2.2,
        vx: (rand() - 0.5) * 14,
        vy: -(6 + rand() * 14),
        phase: rand() * Math.PI * 2,
        freq: 1.0 + rand() * 2.0
      });
    }
  }

  function drawSunflower(fl, time) {
    const parallax = (fl.layer + 1) * 4.5;
    const sway = Math.sin(time * fl.swaySpeed + fl.swayPhase) * fl.swayAmp;
    const hx = fl.baseX + fl.lean + sway + pointerX * parallax;
    const hy = fl.baseY - fl.height + pointerY * (parallax * 0.35);

    ctx.globalAlpha = fl.alpha;

    // Olive-green organic stem
    ctx.strokeStyle = fl.layer === 0 ? '#313D23' : '#4E5F33';
    ctx.lineWidth = Math.max(2, fl.headR * 0.12);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(fl.baseX, fl.baseY);
    ctx.quadraticCurveTo(
      fl.baseX + fl.lean * 0.45 + sway * 0.35,
      fl.baseY - fl.height * 0.5,
      hx,
      hy
    );
    ctx.stroke();

    // Two subtle olive leaves along the stem
    const lx = fl.baseX + fl.lean * 0.42 + sway * 0.28;
    const ly = fl.baseY - fl.height * 0.46;
    ctx.fillStyle = fl.layer === 0 ? '#2E3A20' : '#48592F';
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(lx, ly + side * 8);
      ctx.rotate(side * 0.72 + sway * 0.008);
      ctx.beginPath();
      ctx.ellipse(side * fl.headR * 0.58, 0, fl.headR * 0.58, fl.headR * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Fast GPU-cached bloom sprite blit
    const sp = fl.sprite;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(sway * 0.012);
    ctx.drawImage(sp.canvas, -sp.half, -sp.half, sp.logicalSize, sp.logicalSize);
    ctx.restore();
  }

  function resize() {
    vw = window.innerWidth;
    vh = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, vw < 640 ? 1.25 : 1.5);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    buildScene();
    render(0, 0);
  }

  let startTime = performance.now();
  let lastNow = startTime;
  let rafId = 0;

  function render(time, dt) {
    pointerX += (targetPX - pointerX) * 0.05;
    pointerY += (targetPY - pointerY) * 0.05;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.globalAlpha = 1;
    ctx.fillStyle = skyGradient;
    ctx.fillRect(0, 0, vw, vh);

    // Subtle twinkling stars
    ctx.fillStyle = '#F5F0E1';
    for (let i = 0; i < stars.length; i++) {
      const st = stars[i];
      const tw = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(time * st.speed + st.phase));
      ctx.globalAlpha = tw * 0.72;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Layered swaying sunflowers
    for (let i = 0; i < flowers.length; i++) {
      drawSunflower(flowers[i], time);
    }

    // Floating golden fireflies (cached sprite blit)
    for (let i = 0; i < fireflies.length; i++) {
      const ff = fireflies[i];
      if (!reduceMotion && dt > 0) {
        ff.x += (ff.vx + Math.sin(time * 0.9 + ff.phase) * 8) * dt;
        ff.y += ff.vy * dt;
        if (ff.y < -12) { ff.y = vh + 12; ff.x = (ff.x + vw * 0.37) % vw; }
        if (ff.x < -12) ff.x = vw + 12;
        if (ff.x > vw + 12) ff.x = -12;
      }
      const glow = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(time * ff.freq + ff.phase), 1.6);
      const hr = ff.r * 4.5;
      ctx.globalAlpha = glow;
      ctx.drawImage(fireflySprite, ff.x - hr, ff.y - hr, hr * 2, hr * 2);
    }
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    if (document.hidden) { rafId = 0; return; }
    const dt = Math.min(0.05, (now - lastNow) * 0.001);
    lastNow = now;
    const elapsed = (now - startTime) * 0.001;
    render(reduceMotion ? 0 : elapsed, dt);
    if (!reduceMotion) rafId = requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', (e) => {
    targetPX = ((e.clientX / Math.max(1, vw)) - 0.5) * 2;
    targetPY = ((e.clientY / Math.max(1, vh)) - 0.5) * 2;
  }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !reduceMotion && !rafId) {
      lastNow = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  });

  resize();
  if (!reduceMotion) {
    rafId = requestAnimationFrame(loop);
  }
})();
