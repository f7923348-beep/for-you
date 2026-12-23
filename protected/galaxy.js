(() => {
  'use strict';

  const canvas = document.getElementById('galaxy-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const SRC_W = 1120;
  const SRC_H = 720;
  const CORE_X = SRC_W * 0.50;
  const CORE_Y = SRC_H * 0.54;
  const TILT = -0.16;
  const COS_TILT = Math.cos(TILT);
  const SIN_TILT = Math.sin(TILT);
  const DISK_A = SRC_W * 0.36;
  const DISK_ASPECT = 0.68; // Slightly oval face-on perspective like the reference photo

  // 1. Pre-rendered upright ASCII glyph sprite atlas (zero per-frame text layout cost)
  const PALETTE = [
    '#FFF8E6', // 0: brilliant cream-white core
    '#FFE3AA', // 1: warm golden core
    '#F0BE70', // 2: amber inner bulge
    '#DCE9FF', // 3: bright blue-white star
    '#96B8F5', // 4: luminous spiral blue
    '#6489D4', // 5: mid cosmic slate-blue
    '#3F5B99', // 6: faint outer indigo dust
    '#FF4F6E', // 7: crimson-pink H-II emission knot
    '#FF8097'  // 8: soft rose H-II highlight
  ];
  const GLYPHS = ['.', ':', ',', '-', '~', '+', '*', '#', '%', '@', '0', '8'];
  const SPRITE_SZ = 22;
  const spriteAtlas = PALETTE.map((col) =>
    GLYPHS.map((ch) => {
      const c = document.createElement('canvas');
      c.width = SPRITE_SZ;
      c.height = SPRITE_SZ;
      const g = c.getContext('2d');
      g.font = '700 13px "DM Mono", ui-monospace, monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = col;
      g.fillText(ch, SPRITE_SZ * 0.5, SPRITE_SZ * 0.5);
      return c;
    })
  );

  // Soft warm core + blue halo glow sprite
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 512;
  glowCanvas.height = 512;
  const glowCtx = glowCanvas.getContext('2d');
  const gGrad = glowCtx.createRadialGradient(256, 256, 4, 256, 256, 248);
  gGrad.addColorStop(0.0, 'rgba(255, 246, 214, 0.58)');
  gGrad.addColorStop(0.16, 'rgba(255, 214, 140, 0.30)');
  gGrad.addColorStop(0.42, 'rgba(115, 155, 235, 0.11)');
  gGrad.addColorStop(0.75, 'rgba(65, 95, 175, 0.04)');
  gGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  glowCtx.fillStyle = gGrad;
  glowCtx.fillRect(0, 0, 512, 512);

  // 2. Deep-space starfield cache + twinkling foreground stars
  const rand = mulberry32(20261222);
  const starBgCanvas = document.createElement('canvas');
  starBgCanvas.width = SRC_W;
  starBgCanvas.height = SRC_H;
  const starBgCtx = starBgCanvas.getContext('2d', { alpha: true });
  const twinkleStars = [];
  const flareStars = [];

  (function buildStarfield() {
    starBgCtx.textAlign = 'center';
    starBgCtx.textBaseline = 'middle';
    // 520 crisp static background stars
    for (let i = 0; i < 520; i++) {
      const x = rand() * SRC_W;
      const y = rand() * SRC_H;
      const r = rand();
      const ch = r < 0.55 ? '.' : r < 0.85 ? ':' : r < 0.96 ? '+' : '*';
      const tint = rand();
      const col = tint < 0.35 ? 'rgba(205,222,255,0.75)' : tint < 0.65 ? 'rgba(255,236,205,0.72)' : 'rgba(245,248,255,0.82)';
      starBgCtx.font = `${(7 + rand() * 4.5).toFixed(1)}px "DM Mono", ui-monospace, monospace`;
      starBgCtx.fillStyle = col;
      starBgCtx.fillText(ch, x, y);
    }
    // 140 twinkling stars
    for (let i = 0; i < 140; i++) {
      const x = rand() * SRC_W;
      const y = rand() * SRC_H;
      const tint = rand();
      const colIdx = tint < 0.3 ? 3 : tint < 0.6 ? 1 : 0;
      const glyphIdx = rand() < 0.55 ? 6 : 5; // '*' or '+'
      twinkleStars.push({
        x, y,
        sprite: spriteAtlas[colIdx][glyphIdx],
        size: 8.5 + rand() * 4.5,
        seed: rand() * 30,
        speed: 1.5 + rand() * 2.8
      });
    }
    // 5 bright 4-point diffraction-spike stars (matching the astrophotography feel)
    const flareCoords = [
      [0.92, 0.14], [0.67, 0.67], [0.47, 0.25], [0.16, 0.31], [0.81, 0.44]
    ];
    for (const [fx, fy] of flareCoords) {
      flareStars.push({ x: fx * SRC_W, y: fy * SRC_H, seed: rand() * 20, size: 12 + rand() * 6 });
    }
  })();

  // 3. Build ~2,450 upright ASCII particles for the Grand-Design Spiral Galaxy
  const particles = [];

  // A) Warm Cream-Gold Oval Core Bulge (420 particles)
  for (let i = 0; i < 420; i++) {
    const rn = Math.pow(rand(), 1.85) * 0.24;
    const ang = rand() * Math.PI * 2;
    const z = (rand() - 0.5) * 18 * (1 - rn * 2.4);
    const colIdx = rn < 0.08 ? 0 : rn < 0.16 ? 1 : 2;
    const glyphIdx = rn < 0.10 ? (8 + Math.floor(rand() * 4)) : (5 + Math.floor(rand() * 5));
    particles.push({
      r: rn * DISK_A,
      ang,
      z,
      omega: 0.14 / (0.28 + rn),
      sprite: spriteAtlas[colIdx][glyphIdx],
      size: 0.72 + rand() * 0.52,
      alpha: 0.74 + rand() * 0.26,
      twSeed: rand() * 30
    });
  }

  // B) 2 Main Tightly-Wound Logarithmic Spiral Arms + 3 Feathery Outer Spurs (1,680 particles)
  for (let i = 0; i < 1680; i++) {
    const isSpur = i >= 1120;
    const armCount = isSpur ? 3 : 2;
    const arm = i % armCount;
    const rn = 0.09 + Math.pow(rand(), 0.88) * 0.91;
    const twist = rn * 6.8; // Tightly wound ~1.1 turns like NGC 6744 / M101
    const scatter = (rand() + rand() - 1) * (0.19 + rn * 0.32);
    const armBase = (arm / armCount) * Math.PI * 2 + (isSpur ? 1.15 : 0);
    const ang = armBase + twist + scatter;

    // Dark dust lane modulation along inner edge of arms
    if (scatter < -0.08 && rn > 0.16 && rn < 0.65 && rand() < 0.52) continue;

    const z = (rand() - 0.5) * 12 * (1 - 0.4 * rn);

    // Crimson-pink H-II star-forming knots scattered along the arms
    const isHII = rn > 0.20 && rn < 0.88 && Math.abs(scatter) < 0.16 && rand() < 0.155;
    let colIdx, glyphIdx;
    if (isHII) {
      colIdx = rand() < 0.65 ? 7 : 8;
      glyphIdx = 6 + Math.floor(rand() * 4); // '*', '#', '%', '@'
    } else if (rn < 0.26) {
      colIdx = rand() < 0.55 ? 1 : 2;
      glyphIdx = 4 + Math.floor(rand() * 5);
    } else if (rn < 0.50) {
      colIdx = rand() < 0.35 ? 3 : 4;
      glyphIdx = 3 + Math.floor(rand() * 5);
    } else if (rn < 0.78) {
      colIdx = rand() < 0.22 ? 3 : (rand() < 0.62 ? 4 : 5);
      glyphIdx = Math.floor(rand() * 7);
    } else {
      colIdx = rand() < 0.45 ? 5 : 6;
      glyphIdx = Math.floor(rand() * 5);
    }

    particles.push({
      r: rn * DISK_A,
      ang,
      z,
      omega: 0.14 / (0.28 + rn),
      sprite: spriteAtlas[colIdx][glyphIdx],
      size: (isHII ? 0.78 + rand() * 0.45 : 0.60 + rand() * 0.54) * (1 - rn * 0.18),
      alpha: isHII ? (0.85 + rand() * 0.15) : ((isSpur ? 0.58 : 0.76) * (1 - rn * 0.28) + rand() * 0.18),
      twSeed: rand() * 30
    });
  }

  // C) Lower-right Companion Satellite Galaxy (like the tilted companion in the photo)
  const compParticles = [];
  const COMP_X = SRC_W * 0.725;
  const COMP_Y = SRC_H * 0.79;
  const COMP_ANG = 1.18;
  const COS_C = Math.cos(COMP_ANG), SIN_C = Math.sin(COMP_ANG);
  for (let i = 0; i < 85; i++) {
    const rn = Math.pow(rand(), 1.4);
    const th = rand() * Math.PI * 2;
    const lx = Math.cos(th) * rn * 48;
    const ly = Math.sin(th) * rn * 13;
    const isKnot = rn > 0.25 && rand() < 0.22;
    const colIdx = rn < 0.28 ? 1 : isKnot ? 7 : (rand() < 0.5 ? 4 : 5);
    const glyphIdx = rn < 0.28 ? 8 : (isKnot ? 6 : 2 + Math.floor(rand() * 4));
    compParticles.push({
      dx: lx * COS_C - ly * SIN_C,
      dy: lx * SIN_C + ly * COS_C,
      sprite: spriteAtlas[colIdx][glyphIdx],
      size: 0.62 + rand() * 0.35,
      alpha: 0.55 + (1 - rn) * 0.4
    });
  }

  let vw = 320, vh = 320, dpr = 1;
  const camera = {
    scale: 1, offsetX: 0, offsetY: 0,
    topReserve: 90, availH: 320,

    resize() {
      const rect = canvas.getBoundingClientRect();
      vw = Math.max(1, Math.round(rect.width));
      vh = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 640 ? 1.35 : 1.75);

      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);

      this.topReserve = Math.max(76, Math.min(126, vh * (vw < 640 ? 0.13 : 0.15)));
      this.availH = Math.max(160, vh - this.topReserve);
      this.baseScale = vw < 640
        ? Math.min(vw / (SRC_W * 0.78), this.availH / SRC_H)
        : Math.max(vw / SRC_W, this.availH / SRC_H) * 0.96;
    },

    update(elapsed, panX, panY) {
      const breathZoom = 1 + Math.sin(elapsed * 0.24) * 0.014;
      this.scale = this.baseScale * breathZoom;
      this.offsetX = (vw - SRC_W * this.scale) * 0.5 - panX * this.scale;
      this.offsetY = this.topReserve + (this.availH - SRC_H * this.scale) * 0.5 - panY * this.scale;
    }
  };

  const pointer = {
    tx: 0, ty: 0, x: 0, y: 0,
    onMove(cx, cy) {
      const r = canvas.getBoundingClientRect();
      const nx = ((cx - r.left) / Math.max(1, r.width) - 0.5) * 2;
      const ny = ((cy - r.top) / Math.max(1, r.height) - 0.5) * 2;
      this.tx = clamp(nx, -1, 1) * 16;
      this.ty = clamp(ny, -1, 1) * 10;
    },
    onLeave() { this.tx = 0; this.ty = 0; },
    step() {
      this.x += (this.tx - this.x) * 0.06;
      this.y += (this.ty - this.y) * 0.06;
    }
  };

  canvas.addEventListener('pointermove', (e) => pointer.onMove(e.clientX, e.clientY), { passive: true });
  canvas.addEventListener('pointerdown', (e) => pointer.onMove(e.clientX, e.clientY), { passive: true });
  canvas.addEventListener('pointerleave', () => pointer.onLeave(), { passive: true });
  canvas.addEventListener('pointercancel', () => pointer.onLeave(), { passive: true });

  camera.resize();
  window.addEventListener('resize', () => camera.resize(), { passive: true });

  let startTime = null;
  let inViewport = false;
  let rafId = 0;

  function renderFrame(now) {
    if (!startTime) startTime = now;
    const elapsed = (now - startTime) * 0.001;

    pointer.step();
    camera.update(elapsed, pointer.x, pointer.y);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, vw, vh);

    const s = camera.scale;
    const ox = camera.offsetX;
    const oy = camera.offsetY;
    const reveal = smoothstep(0.0, 1.8, elapsed);

    // 1. Deep-space starfield background
    ctx.globalAlpha = reveal;
    ctx.drawImage(starBgCanvas, ox + pointer.x * 0.25 * s, oy + pointer.y * 0.25 * s, SRC_W * s, SRC_H * s);

    // 2. Twinkling foreground stars (pre-rendered sprites) + 4-point diffraction-spike stars
    for (let i = 0; i < twinkleStars.length; i++) {
      const st = twinkleStars[i];
      const tw = 0.28 + 0.72 * (0.5 + 0.5 * Math.sin(elapsed * st.speed + st.seed));
      const sx = ox + (st.x + pointer.x * 0.25) * s;
      const sy = oy + (st.y + pointer.y * 0.25) * s;
      if (sx < -20 || sx > vw + 20 || sy < -20 || sy > vh + 20) continue;
      const sz = st.size * s * 1.65;
      ctx.globalAlpha = reveal * tw;
      ctx.drawImage(st.sprite, sx - sz * 0.5, sy - sz * 0.5, sz, sz);
    }
    for (let i = 0; i < flareStars.length; i++) {
      const fs = flareStars[i];
      const tw = 0.65 + 0.35 * Math.sin(elapsed * 1.8 + fs.seed);
      const fx = ox + (fs.x + pointer.x * 0.25) * s;
      const fy = oy + (fs.y + pointer.y * 0.25) * s;
      const len = fs.size * s * tw;
      ctx.globalAlpha = reveal * tw * 0.85;
      ctx.strokeStyle = '#FFF9EE';
      ctx.lineWidth = Math.max(1, s * 1.1);
      ctx.beginPath();
      ctx.moveTo(fx - len, fy); ctx.lineTo(fx + len, fy);
      ctx.moveTo(fx, fy - len); ctx.lineTo(fx, fy + len);
      ctx.stroke();
    }

    // 3. Soft warm golden core glow + blue spiral halo
    const coreSX = ox + CORE_X * s;
    const coreSY = oy + CORE_Y * s;
    const glowR = DISK_A * s * 0.96;
    ctx.save();
    ctx.translate(coreSX, coreSY);
    ctx.rotate(TILT);
    ctx.scale(1, DISK_ASPECT);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = reveal * (0.82 + 0.18 * Math.sin(elapsed * 1.1));
    ctx.drawImage(glowCanvas, -glowR, -glowR, glowR * 2, glowR * 2);
    ctx.restore();

    // 4. Upright 3D-projected rotating ASCII spiral galaxy particles
    const baseSpr = Math.max(9.5, Math.round(s * 17));
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const a = p.ang + elapsed * p.omega;
      const gx = Math.cos(a) * p.r;
      const gy = Math.sin(a) * p.r * DISK_ASPECT + p.z;

      const sx = coreSX + (gx * COS_TILT - gy * SIN_TILT) * s;
      const sy = coreSY + (gx * SIN_TILT + gy * COS_TILT) * s;
      if (sx < -20 || sx > vw + 20 || sy < -20 || sy > vh + 20) continue;

      const tw = 0.80 + 0.20 * Math.sin(elapsed * 2.0 + p.twSeed);
      const sz = baseSpr * p.size;
      ctx.globalAlpha = reveal * p.alpha * tw;
      ctx.drawImage(p.sprite, sx - sz * 0.5, sy - sz * 0.5, sz, sz);
    }

    // 5. Companion satellite galaxy in lower-right
    const compSX = ox + COMP_X * s;
    const compSY = oy + COMP_Y * s;
    for (let i = 0; i < compParticles.length; i++) {
      const cp = compParticles[i];
      const sx = compSX + cp.dx * s;
      const sy = compSY + cp.dy * s;
      if (sx < -20 || sx > vw + 20 || sy < -20 || sy > vh + 20) continue;
      const sz = baseSpr * cp.size;
      ctx.globalAlpha = reveal * cp.alpha;
      ctx.drawImage(cp.sprite, sx - sz * 0.5, sy - sz * 0.5, sz, sz);
    }

    ctx.globalAlpha = 1;

    if (inViewport && !document.hidden) {
      rafId = requestAnimationFrame(renderFrame);
    } else {
      rafId = 0;
    }
  }

  function startLoop() {
    if (!rafId && inViewport && !document.hidden) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      inViewport = entries.some(e => e.isIntersecting);
      if (inViewport) startLoop();
    }, { threshold: 0.02 }).observe(canvas);
  } else {
    inViewport = true;
    startLoop();
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && inViewport) startLoop();
  });

  window.__GALAXY__ = {
    replay() {
      startTime = performance.now();
      startLoop();
    }
  };
})();
