(() => {
  'use strict';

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

  const ASCII_RAMP = ['.', ':', ',', '-', '~', '+', '*', '#', '%', '@', '0', '8'];
  const GOLD_COLORS = ['#FFF8E6', '#FFE3AA', '#F0BE70'];
  const BLUE_COLORS = ['#DCE9FF', '#96B8F5', '#6489D4'];

  class MemoryDecoder {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: true });
      this.dpr = 1;
      this.width = 1;
      this.height = 1;

      this.rafId = 0;
      this.mode = 'idle'; // 'idle' | 'decode' | 'ambient' | 'dissolve'
      this.startTime = 0;
      this.duration = 1800;
      this.onComplete = null;
      this.onRevealReady = null;
      this.revealSignaled = false;

      // Target media box inside canvas coordinates
      this.box = { x: 0, y: 0, w: 320, h: 240 };

      // Preloaded image cache: src -> { status: 'loading'|'ready'|'error', img, natW, natH, sampleCanvas, grid }
      this.cache = new Map();

      // Pre-allocated grid buffers (max 44 x 36 = 1584 cells)
      this.MAX_CELLS = 1600;
      this.cols = 0;
      this.rows = 0;
      this.cellCount = 0;
      this.cellR = new Uint8Array(this.MAX_CELLS);
      this.cellG = new Uint8Array(this.MAX_CELLS);
      this.cellB = new Uint8Array(this.MAX_CELLS);
      this.cellLum = new Float32Array(this.MAX_CELLS);
      this.cellGlyph = new Uint8Array(this.MAX_CELLS);
      this.cellThreshold = new Float32Array(this.MAX_CELLS);
      this.cellDriftX = new Float32Array(this.MAX_CELLS);
      this.cellDriftY = new Float32Array(this.MAX_CELLS);

      // Pre-allocated cosmic particle buffers (140 particles)
      this.PARTICLE_COUNT = 140;
      this.pAngle = new Float32Array(this.PARTICLE_COUNT);
      this.pEdge = new Float32Array(this.PARTICLE_COUNT);
      this.pSpeed = new Float32Array(this.PARTICLE_COUNT);
      this.pSize = new Float32Array(this.PARTICLE_COUNT);
      this.pSeed = new Float32Array(this.PARTICLE_COUNT);
      this.pColorIdx = new Uint8Array(this.PARTICLE_COUNT);
      this.pGlyphIdx = new Uint8Array(this.PARTICLE_COUNT);
      this._initParticles(20261222);

      // Offscreen canvas for pixel sampling & pre-allocated progressive pixelation buffer
      this.sampleCanvas = document.createElement('canvas');
      this.sampleCtx = this.sampleCanvas.getContext('2d', { willReadFrequently: true });
      this.pixelCanvas = document.createElement('canvas');
      this.pixelCanvas.width = 640;
      this.pixelCanvas.height = 640;
      this.pixelCtx = this.pixelCanvas.getContext('2d');
      this._lastPxW = 0;
      this._lastPxH = 0;
      this._lastPxSrc = null;

      // Pre-rendered ASCII particle glyph atlas (zero per-frame font parsing)
      this._particleAtlas = this._buildParticleAtlas();

      this.activeSource = null; // HTMLImageElement or null (for video/fallback)
      this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this._pausedAt = 0;
    }

    _buildParticleAtlas() {
      const colors = GOLD_COLORS.concat(BLUE_COLORS);
      const sz = 24;
      return colors.map((col) =>
        ASCII_RAMP.map((ch) => {
          const c = document.createElement('canvas');
          c.width = sz;
          c.height = sz;
          const g = c.getContext('2d');
          g.font = '600 14px "DM Mono", ui-monospace, monospace';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = col;
          g.fillText(ch, sz * 0.5, sz * 0.5);
          return c;
        })
      );
    }

    pause() {
      if (this.mode === 'idle' || this._pausedAt) return;
      this._pausedAt = performance.now();
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
    }

    resume() {
      if (!this._pausedAt || this.mode === 'idle') return;
      const delta = performance.now() - this._pausedAt;
      this._pausedAt = 0;
      this.startTime += delta;
      if (!this.rafId) {
        this.rafId = requestAnimationFrame((n) => this._tick(n));
      }
    }

    _initParticles(seed) {
      const rand = mulberry32(seed);
      for (let i = 0; i < this.PARTICLE_COUNT; i++) {
        this.pAngle[i] = rand() * Math.PI * 2;
        this.pEdge[i] = rand();
        this.pSpeed[i] = 0.4 + rand() * 1.1;
        this.pSize[i] = 8 + rand() * 6;
        this.pSeed[i] = rand() * 20;
        this.pColorIdx[i] = i % 6; // alternates gold & blue
        this.pGlyphIdx[i] = Math.floor(rand() * ASCII_RAMP.length);
      }
    }

    resize(w, h) {
      this.width = Math.max(1, Math.round(w));
      this.height = Math.max(1, Math.round(h));
      this.dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 640 ? 1.5 : 2);
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
    }

    setBox(x, y, w, h) {
      this.box.x = x;
      this.box.y = y;
      this.box.w = Math.max(40, w);
      this.box.h = Math.max(40, h);
    }

    preloadImage(src) {
      if (!src) return Promise.resolve({ status: 'error' });
      const existing = this.cache.get(src);
      if (existing) {
        if (existing.promise) return existing.promise;
        return Promise.resolve(existing);
      }

      const entry = { status: 'loading', img: null, natW: 0, natH: 0 };
      const promise = new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        const onSuccess = () => {
          entry.status = 'ready';
          entry.img = img;
          entry.natW = img.naturalWidth || 800;
          entry.natH = img.naturalHeight || 600;
          entry.promise = null;
          resolve(entry);
        };
        const onFail = () => {
          entry.status = 'error';
          entry.img = null;
          entry.promise = null;
          resolve(entry);
        };
        img.onload = () => {
          if (typeof img.decode === 'function') {
            img.decode().then(onSuccess).catch(onSuccess);
          } else {
            onSuccess();
          }
        };
        img.onerror = onFail;
        img.src = src;
      });

      entry.promise = promise;
      this.cache.set(src, entry);
      return promise;
    }

    _buildGridFromSource(img, seed) {
      const aspect = this.box.w / Math.max(1, this.box.h);
      const targetCols = clamp(Math.round(Math.sqrt(560 * aspect)), 18, 32);
      const targetRows = clamp(Math.round(targetCols / Math.max(0.4, aspect)), 14, 26);
      this.cols = targetCols;
      this.rows = targetRows;
      this.cellCount = targetCols * targetRows;

      const rand = mulberry32(seed);
      let data = null;

      if (img) {
        this.sampleCanvas.width = targetCols;
        this.sampleCanvas.height = targetRows;
        this.sampleCtx.clearRect(0, 0, targetCols, targetRows);
        this.sampleCtx.drawImage(img, 0, 0, targetCols, targetRows);
        try {
          data = this.sampleCtx.getImageData(0, 0, targetCols, targetRows).data;
        } catch (e) {
          data = null;
        }
      }

      for (let r = 0; r < targetRows; r++) {
        const ny = (r / Math.max(1, targetRows - 1)) - 0.5;
        for (let c = 0; c < targetCols; c++) {
          const idx = r * targetCols + c;
          const nx = (c / Math.max(1, targetCols - 1)) - 0.5;

          let R, G, B, lum;
          if (data) {
            const p = idx * 4;
            R = data[p];
            G = data[p + 1];
            B = data[p + 2];
            lum = (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255;
          } else {
            // Synthetic cosmic nebula gradient for video / fallback reconstruction
            const dist = Math.sqrt(nx * nx + ny * ny);
            const glow = Math.exp(-dist * dist * 7.5);
            R = Math.round(40 + glow * 205);
            G = Math.round(65 + glow * 155);
            B = Math.round(135 + glow * 90);
            lum = clamp(0.18 + glow * 0.78, 0, 1);
          }

          this.cellR[idx] = R;
          this.cellG[idx] = G;
          this.cellB[idx] = B;
          this.cellLum[idx] = lum;
          this.cellGlyph[idx] = clamp(Math.floor(lum * (ASCII_RAMP.length - 1)), 0, ASCII_RAMP.length - 1);

          // Irregular scan timing: top-to-bottom + subtle radial & random jitter
          const rowFrac = r / Math.max(1, targetRows - 1);
          const radial = Math.sqrt(nx * nx + ny * ny) * 0.25;
          this.cellThreshold[idx] = clamp(rowFrac * 0.58 + radial * 0.22 + rand() * 0.20, 0, 0.98);
          this.cellDriftX[idx] = (rand() - 0.5) * 44;
          this.cellDriftY[idx] = (rand() - 0.5) * 34;
        }
      }
    }

    startDecode({ img = null, duration = 1800, seed = 1, onRevealReady = null, onComplete = null }) {
      this.cancel();
      this.activeSource = img;
      this.duration = this.reducedMotion ? Math.min(duration, 450) : duration;
      this.onRevealReady = onRevealReady;
      this.onComplete = onComplete;
      this.revealSignaled = false;

      this._initParticles(20261222 + seed * 97);
      this._buildGridFromSource(img, 4242 + seed * 131);
      this._lastPxW = 0;
      this._lastPxH = 0;
      this._lastPxSrc = null;

      this.mode = 'decode';
      this.startTime = performance.now();
      if (!document.hidden) {
        this._tick(this.startTime);
      } else {
        this._pausedAt = this.startTime;
      }
    }

    startAmbient() {
      if (this.mode === 'ambient') return;
      this.cancel();
      if (this.reducedMotion) return;
      this.mode = 'ambient';
      this.startTime = performance.now();
      if (!document.hidden) {
        this._tick(this.startTime);
      } else {
        this._pausedAt = this.startTime;
      }
    }

    startDissolve({ img = null, duration = 650, onComplete = null }) {
      this.cancel();
      this.activeSource = img;
      this.duration = this.reducedMotion ? 220 : duration;
      this.onComplete = onComplete;
      this.onRevealReady = null;
      this.mode = 'dissolve';
      this.startTime = performance.now();
      if (!document.hidden) {
        this._tick(this.startTime);
      } else {
        this._pausedAt = this.startTime;
      }
    }

    cancel() {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      this._pausedAt = 0;
      this.mode = 'idle';
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx.clearRect(0, 0, this.width, this.height);
    }

    _tick(now) {
      const elapsed = now - this.startTime;

      if (this.mode === 'decode') {
        const t = clamp(elapsed / this.duration, 0, 1);
        this._renderDecode(elapsed, t);

        if (!this.revealSignaled && t >= 0.88) {
          this.revealSignaled = true;
          if (typeof this.onRevealReady === 'function') this.onRevealReady();
        }

        if (t >= 1) {
          const cb = this.onComplete;
          this.onComplete = null;
          this.mode = this.reducedMotion ? 'idle' : 'ambient';
          this.startTime = now;
          if (this.reducedMotion) {
            this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
            this.ctx.clearRect(0, 0, this.width, this.height);
            this.rafId = 0;
          }
          if (typeof cb === 'function') cb();
          if (this.mode === 'ambient' && !this._pausedAt && !this.rafId && !document.hidden) {
            this.rafId = requestAnimationFrame((n) => this._tick(n));
          }
          return;
        }
      } else if (this.mode === 'ambient') {
        this._renderAmbient(elapsed);
      } else if (this.mode === 'dissolve') {
        const t = clamp(elapsed / this.duration, 0, 1);
        this._renderDissolve(t);
        if (t >= 1) {
          const cb = this.onComplete;
          this.onComplete = null;
          this.cancel();
          if (typeof cb === 'function') cb();
          return;
        }
      } else {
        return;
      }

      this.rafId = requestAnimationFrame((n) => this._tick(n));
    }

    _renderDecode(elapsedMs, t) {
      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.width, this.height);

      const { x, y, w, h } = this.box;

      if (this.reducedMotion) {
        // Gentle golden shimmer for reduced motion
        this._drawEdgeParticles(elapsedMs * 0.0005, 0.45 * (1 - t * 0.5), 1 - t);
        return;
      }

      // Phase boundaries normalized to 1800ms:
      // P1: 0.00 - 0.25 (0 - 450ms)  Cosmic Fragments
      // P2: 0.25 - 0.67 (450 - 1200ms) Image Reconstruction
      // P3: 0.67 - 0.92 (1200 - 1650ms) Resolution
      // P4: 0.92 - 1.00 (1650 - 1800ms) Full Memory

      const p1 = smoothstep(0.0, 0.25, t);
      const p2 = smoothstep(0.25, 0.67, t);
      const p3 = smoothstep(0.67, 0.92, t);
      const p4 = smoothstep(0.92, 1.0, t);

      // Clip interior reconstruction to match .mp-frame border-radius: 12px
      ctx.save();
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, w, h, 12);
      } else {
        ctx.rect(x, y, w, h);
      }
      ctx.clip();

      // Subtle dark cosmic backdrop inside the frame during early phases
      const bgAlpha = 0.88 * (1 - p4);
      if (bgAlpha > 0.01) {
        ctx.fillStyle = `rgba(3, 5, 12, ${bgAlpha.toFixed(3)})`;
        ctx.fillRect(x, y, w, h);
      }

      // Phase 3 -> 4: Progressive pixelated-to-sharp underlying image reveal (pre-allocated buffer, quantized steps)
      if (this.activeSource && p2 > 0.15) {
        const resAlpha = smoothstep(0.32, 0.88, t) * (1 - p4);
        if (resAlpha > 0.01) {
          const rawScale = 0.08 + 0.92 * smoothstep(0.45, 0.90, t);
          const pxScale = Math.round(rawScale * 20) / 20;
          const fit = Math.min(1, this.pixelCanvas.width / w, this.pixelCanvas.height / h);
          const pw = Math.max(16, Math.round(w * fit * pxScale));
          const ph = Math.max(16, Math.round(h * fit * pxScale));
          if (pw !== this._lastPxW || ph !== this._lastPxH || this.activeSource !== this._lastPxSrc) {
            this.pixelCtx.imageSmoothingEnabled = pxScale > 0.5;
            this.pixelCtx.clearRect(0, 0, pw, ph);
            this.pixelCtx.drawImage(this.activeSource, 0, 0, pw, ph);
            this._lastPxW = pw;
            this._lastPxH = ph;
            this._lastPxSrc = this.activeSource;
          }

          ctx.globalAlpha = resAlpha;
          ctx.imageSmoothingEnabled = pxScale > 0.65;
          ctx.drawImage(this.pixelCanvas, 0, 0, pw, ph, x, y, w, h);
          ctx.globalAlpha = 1;
        }
      }

      // Phase 1 & 2 & 3: Grid ASCII reconstruction + pixel cells (sprite-atlas glyphs — zero per-frame fillText)
      const cols = this.cols;
      const rows = this.rows;
      const cw = w / cols;
      const ch = h / rows;
      const glyphDrawSz = Math.max(9, Math.min(20, Math.min(cw, ch) * 1.18));

      const scanY = y + h * smoothstep(0.18, 0.72, t);
      const asciiFade = 1 - smoothstep(0.68, 0.94, t);

      if (asciiFade > 0.01) {
        const colorMix = smoothstep(0.22, 0.65, t);
        const invMix = 1 - colorMix;
        const p3Inv = 1 - p3;

        for (let r = 0; r < rows; r++) {
          const cy = y + (r + 0.5) * ch;
          for (let c = 0; c < cols; c++) {
            const idx = r * cols + c;
            const thresh = this.cellThreshold[idx];

            // Cell activation progress
            const cellP = clamp((t * 1.15 - thresh * 0.55) / 0.42, 0, 1);
            if (cellP <= 0.02) continue;

            const drift = 1 - smoothstep(0.0, 0.75, cellP);
            const cx = x + (c + 0.5) * cw + this.cellDriftX[idx] * drift;
            const cyPos = cy + this.cellDriftY[idx] * drift;

            // Pixel block emerges in Phase 2, dissolves as sharp image takes over in Phase 3
            const blockAlpha = smoothstep(0.35, 0.85, cellP) * p3Inv * 0.78;
            if (blockAlpha > 0.02) {
              const isBlue = (idx % 3 === 0);
              const gr = isBlue ? 150 : 255;
              const gg = isBlue ? 184 : 227;
              const gb = isBlue ? 245 : 170;
              const mr = (gr * invMix + this.cellR[idx] * colorMix) | 0;
              const mg = (gg * invMix + this.cellG[idx] * colorMix) | 0;
              const mb = (gb * invMix + this.cellB[idx] * colorMix) | 0;
              ctx.globalAlpha = blockAlpha;
              ctx.fillStyle = `rgb(${mr},${mg},${mb})`;
              ctx.fillRect(cx - cw * 0.5, cyPos - ch * 0.5, cw + 0.6, ch + 0.6);
            }

            // ASCII glyph sprite overlay (gold/blue cosmic atlas)
            const glyphAlpha = cellP * asciiFade * (0.45 + 0.55 * this.cellLum[idx]);
            if (glyphAlpha > 0.03) {
              const atlasColorIdx = (idx % 3 === 0)
                ? (this.cellLum[idx] > 0.6 ? 3 : 4)
                : (this.cellLum[idx] > 0.65 ? 0 : (this.cellLum[idx] > 0.35 ? 1 : 2));
              const sprite = this._particleAtlas[atlasColorIdx][this.cellGlyph[idx]];
              ctx.globalAlpha = glyphAlpha;
              ctx.drawImage(sprite, cx - glyphDrawSz * 0.5, cyPos - glyphDrawSz * 0.5, glyphDrawSz, glyphDrawSz);
            }
          }
        }
        ctx.globalAlpha = 1;
      }

      // Horizontal cosmic scanning sweep beam (Phase 2)
      if (t > 0.14 && t < 0.78) {
        const beamAlpha = Math.sin(clamp((t - 0.14) / 0.64, 0, 1) * Math.PI) * 0.55;
        const grad = ctx.createLinearGradient(x, scanY - 18, x, scanY + 18);
        grad.addColorStop(0, 'rgba(255, 227, 170, 0)');
        grad.addColorStop(0.5, `rgba(255, 227, 170, ${beamAlpha.toFixed(3)})`);
        grad.addColorStop(1, 'rgba(150, 184, 245, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x, scanY - 18, w, 36);
      }

      // Subtle golden highlight diagonal sweep (Phase 3)
      if (t > 0.62 && t < 0.96) {
        const sp = (t - 0.62) / 0.34;
        const sx = x - w * 0.25 + sp * (w * 1.5);
        const sweepGrad = ctx.createLinearGradient(sx - 60, y, sx + 60, y + h);
        sweepGrad.addColorStop(0, 'rgba(255, 240, 200, 0)');
        sweepGrad.addColorStop(0.5, `rgba(255, 232, 175, ${(Math.sin(sp * Math.PI) * 0.22).toFixed(3)})`);
        sweepGrad.addColorStop(1, 'rgba(255, 240, 200, 0)');
        ctx.fillStyle = sweepGrad;
        ctx.fillRect(x, y, w, h);
      }

      ctx.restore(); // end rounded-rect interior clip

      // Cosmic boundary & inward-drifting particles (Phase 1 -> Phase 4)
      const inwardFactor = 1 - p2;
      const particleAlpha = 0.85 * (1 - p4 * 0.45);
      this._drawEdgeParticles(elapsedMs * 0.001, particleAlpha, inwardFactor);
    }

    _renderAmbient(elapsedMs) {
      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.width, this.height);
      if (this.reducedMotion) return;
      this._drawEdgeParticles(elapsedMs * 0.001, 0.42, 0.0);
    }

    _renderDissolve(t) {
      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.width, this.height);

      const { x, y, w, h } = this.box;
      const fade = 1 - smoothstep(0, 1, t);

      // Dissolve remaining highlights into outward-drifting cosmic particles (sprite atlas)
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;
      const spread = t * Math.max(w, h) * 0.42;

      for (let i = 0; i < this.PARTICLE_COUNT; i++) {
        const ang = this.pAngle[i] + t * 0.8;
        const baseR = (0.25 + this.pEdge[i] * 0.45) * Math.min(w, h) * 0.55;
        const px = cx + Math.cos(ang) * (baseR + spread * this.pSpeed[i]);
        const py = cy + Math.sin(ang) * (baseR + spread * this.pSpeed[i] * 0.85);
        ctx.globalAlpha = fade * (0.45 + 0.55 * (1 - this.pEdge[i]));
        const sprite = this._particleAtlas[this.pColorIdx[i]][this.pGlyphIdx[i]];
        const sz = this.pSize[i] * 1.5;
        ctx.drawImage(sprite, px - sz * 0.5, py - sz * 0.5, sz, sz);
      }
      ctx.globalAlpha = 1;
    }

    _drawEdgeParticles(timeSec, alpha, inwardFactor) {
      const ctx = this.ctx;
      const { x, y, w, h } = this.box;
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;
      // Keep settled ambient particles gently outside the golden border so photos stay crisp
      const outwardPad = (1 - inwardFactor) * 14;

      for (let i = 0; i < this.PARTICLE_COUNT; i++) {
        const side = i % 4;
        const e = this.pEdge[i];
        let bx, by;
        if (side === 0) { bx = x + e * w; by = y - outwardPad; }
        else if (side === 1) { bx = x + w + outwardPad; by = y + e * h; }
        else if (side === 2) { bx = x + e * w; by = y + h + outwardPad; }
        else { bx = x - outwardPad; by = y + e * h; }

        const drift = 4 + 4 * Math.sin(timeSec * this.pSpeed[i] + this.pSeed[i]);
        const pull = inwardFactor * (0.12 + 0.28 * ((i % 5) / 4));
        const px = bx + (cx - bx) * pull + Math.cos(this.pAngle[i] + timeSec) * drift;
        const py = by + (cy - by) * pull + Math.sin(this.pAngle[i] + timeSec) * drift;

        const tw = 0.45 + 0.55 * Math.sin(timeSec * 2.2 + this.pSeed[i]);
        ctx.globalAlpha = alpha * tw;
        const sprite = this._particleAtlas[this.pColorIdx[i]][this.pGlyphIdx[i]];
        const sz = this.pSize[i] * 1.45;
        ctx.drawImage(sprite, px - sz * 0.5, py - sz * 0.5, sz, sz);
      }
      ctx.globalAlpha = 1;
    }
  }

  window.MemoryDecoder = MemoryDecoder;
})();
