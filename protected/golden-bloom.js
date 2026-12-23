    (() => {
      // ======================================================================
      // 1. DETERMINISTIC PRNG & MATH HELPERS
      // ======================================================================
      function mulberry32(seed) {
        let a = seed >>> 0;
        return () => {
          a |= 0;
          a = (a + 0x6D2B79F5) | 0;
          let r = Math.imul(a ^ (a >>> 15), 1 | a);
          r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
          return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
        };
      }

      const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
      const smoothstep = (e0, e1, x) => {
        const t = clamp((x - e0) / (e1 - e0), 0, 1);
        return t * t * (3 - 2 * t);
      };

      function evalCubic(p0, p1, p2, p3, t) {
        const it = 1 - t;
        return (
          it * it * it * p0 +
          3 * it * it * t * p1 +
          3 * it * t * t * p2 +
          t * t * t * p3
        );
      }

      // ======================================================================
      // 2. PRE-RENDERED OPTICAL SPRITES (LOCKED 60 FPS SPECULAR QUALITY)
      // ======================================================================
      function makeSprite(size, drawFn) {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        drawFn(c.getContext('2d'), size * 0.5);
        return c;
      }

      // Crisp specular white-gold pearl bead with tight amber micro-halo
      const pearlSprite = makeSprite(64, (g, h) => {
        const grad = g.createRadialGradient(h, h, 0, h, h, h);
        grad.addColorStop(0.00, 'rgba(255, 255, 255, 1.0)');
        grad.addColorStop(0.16, 'rgba(255, 252, 224, 0.98)');
        grad.addColorStop(0.34, 'rgba(255, 212, 82, 0.80)');
        grad.addColorStop(0.62, 'rgba(255, 138, 0, 0.28)');
        grad.addColorStop(1.00, 'rgba(255, 90, 0, 0.0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, h * 2, h * 2);
      });

      // Authentic f/1.4 circular optical bokeh disc
      const bokehSprite = makeSprite(64, (g, h) => {
        const grad = g.createRadialGradient(h, h, 0, h, h, h * 0.92);
        grad.addColorStop(0.00, 'rgba(255, 236, 170, 0.72)');
        grad.addColorStop(0.55, 'rgba(255, 186, 56, 0.58)');
        grad.addColorStop(0.76, 'rgba(255, 206, 92, 0.62)');
        grad.addColorStop(0.90, 'rgba(235, 128, 12, 0.22)');
        grad.addColorStop(1.00, 'rgba(210, 90, 0, 0.0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, h * 2, h * 2);
      });

      // Incandescent white-gold calyx heart glow
      const heartSprite = makeSprite(160, (g, h) => {
        const grad = g.createRadialGradient(h, h, 0, h, h, h);
        grad.addColorStop(0.00, 'rgba(255, 255, 244, 1.0)');
        grad.addColorStop(0.18, 'rgba(255, 242, 162, 0.96)');
        grad.addColorStop(0.42, 'rgba(255, 194, 42, 0.64)');
        grad.addColorStop(0.70, 'rgba(232, 118, 0, 0.22)');
        grad.addColorStop(1.00, 'rgba(180, 68, 0, 0.0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, h * 2, h * 2);
      });

      // Delicate 4-point specular star glint sprite
      const starSprite = makeSprite(64, (g, h) => {
        // Soft warm core
        const core = g.createRadialGradient(h, h, 0, h, h, h * 0.48);
        core.addColorStop(0.00, 'rgba(255, 255, 255, 1.0)');
        core.addColorStop(0.28, 'rgba(255, 238, 168, 0.85)');
        core.addColorStop(0.65, 'rgba(255, 170, 32, 0.22)');
        core.addColorStop(1.00, 'rgba(255, 140, 0, 0.0)');
        g.fillStyle = core;
        g.fillRect(0, 0, h * 2, h * 2);

        // Crisp 4-point cross spikes
        g.save();
        g.translate(h, h);
        for (let i = 0; i < 2; i++) {
          g.rotate(i * Math.PI * 0.5);
          const spike = g.createLinearGradient(-h, 0, h, 0);
          spike.addColorStop(0.00, 'rgba(255, 210, 90, 0)');
          spike.addColorStop(0.42, 'rgba(255, 236, 175, 0.62)');
          spike.addColorStop(0.50, 'rgba(255, 255, 255, 1.0)');
          spike.addColorStop(0.58, 'rgba(255, 236, 175, 0.62)');
          spike.addColorStop(1.00, 'rgba(255, 210, 90, 0)');
          g.fillStyle = spike;
          g.beginPath();
          g.moveTo(-h, 0);
          g.quadraticCurveTo(0, -1.6, h, 0);
          g.quadraticCurveTo(0, 1.6, -h, 0);
          g.fill();
        }
        g.restore();
      });

      // ======================================================================
      // 3. DOM ELEMENTS & CANVAS CONTEXTS
      // ======================================================================
      const stage = document.getElementById('stage');
      const sceneCanvas = document.getElementById('sceneCanvas');
      const sceneCtx = sceneCanvas.getContext('2d', { alpha: false });

      const sparkCanvas = document.getElementById('sparkles');
      const sparkCtx = sparkCanvas.getContext('2d');


      // Offscreen cached canvases for 3-layer DSLR optical depth-of-field
      const bgCanvas = document.createElement('canvas');
      const bgCtx = bgCanvas.getContext('2d');
      const midCanvas = document.createElement('canvas');
      const midCtx = midCanvas.getContext('2d');

      const BG_SCALE = 0.22;
      const MID_SCALE = 0.44;

      // Dimensions & state
      let W = 1, H = 1, DPR = 1;
      let coreW = 1, stageH = 1, offsetX = 0;

      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let simTime = 0;
      let lastNow = 0;
      let rafId = 0;
      let running = false;
      let inViewport = true;

      // Scene & atmospheric entities
      let layers = [[], [], []];
      let blades = [];
      let twinkles = [];
      let pollen = [];
      let fireflies = [];

      const mapX = (nx) => offsetX + nx * coreW;
      const mapY = (ny) => ny * stageH;
      const mapR = (nr) => nr * coreW;

      // ======================================================================
      // 4. 3D PROJECTED GOLDEN FIBER-OPTIC FLOWER BUILDERS
      // ======================================================================
      function buildFlower(rand, cfg) {
        const {
          x, y,
          baseX, baseY = mapY(1.05),
          midX = null, midY = null,
          radius,
          pitchDeg = 24,
          rollDeg = 0,
          tuftLeanX = 0,
          layer = 2,
          kind = 'major',
          stemWTop = 2.6,
          stemWBase = 5.4,
          rimSide = 1,
          hasStem = true
        } = cfg;

        const pitch = (pitchDeg * Math.PI) / 180;
        const roll = (rollDeg * Math.PI) / 180;

        let cp1x, cp1y, cp2x, cp2y;
        if (midX !== null && midY !== null) {
          cp1x = baseX + (midX - baseX) * 1.18;
          cp1y = baseY - (baseY - midY) * 0.56;
          cp2x = midX - (x - midX) * 0.48;
          cp2y = midY - (midY - y) * 0.48;
        } else {
          const lean = x - baseX;
          cp1x = baseX + lean * 0.28;
          cp1y = baseY - (baseY - y) * 0.38;
          cp2x = x - lean * 0.18;
          cp2y = y + (baseY - y) * 0.34;
        }

        const backOuter = [];
        const frontOuter = [];
        const innerTuft = [];
        const whiskers = [];
        const tendrils = [];

        const pushOuter = (item) => {
          if (item.dz < 0) backOuter.push(item);
          else frontOuter.push(item);
        };

        if (kind === 'hero') {
          // 155+ dense upright vertical/slightly fanning inner tuft threads
          const tuftCount = 158;
          for (let i = 0; i < tuftCount; i++) {
            const theta = (i / tuftCount) * Math.PI * 2 + (rand() - 0.5) * 0.12;
            const ringBias = 0.24 + 0.76 * Math.sqrt(rand());
            const rTop = radius * (0.20 + 0.09 * ringBias);
            const hTop = radius * (0.48 + 0.14 * rand()) * (0.92 + 0.08 * Math.sin(theta));
            innerTuft.push({
              dx: Math.cos(theta),
              dz: Math.sin(theta),
              rMid: rTop * (0.52 + 0.18 * rand()),
              rTop,
              hMid: hTop * 0.56,
              hTop,
              leanX: tuftLeanX * radius,
              thick: 0.42 + rand() * 0.42,
              tipR: 1.5 + rand() * 1.2,
              phase: rand() * Math.PI * 2,
              twinkle: 1.2 + rand() * 2.0,
              brightness: 0.78 + 0.22 * rand()
            });
          }

          // 185+ wide sweeping outer optical-fiber canopy filaments curling inward at tips
          const outerCount = 185;
          for (let i = 0; i < outerCount; i++) {
            const theta = (i / outerCount) * Math.PI * 2 + (rand() - 0.5) * 0.10;
            const dx = Math.cos(theta);
            const dz = Math.sin(theta);
            const tier = rand();
            const crownLift = 1.0 + 0.20 * Math.max(0, -dz) + 0.12 * Math.max(0, -dx);
            const rFlare = radius * (0.76 + 0.34 * Math.pow(tier, 0.55));
            const hookIn = 0.10 + 0.14 * rand();
            const rTip = rFlare * (1.0 - hookIn);
            const hMid = radius * (-0.02 + 0.18 * tier) * crownLift;
            const hTip = radius * (0.16 + 0.46 * Math.pow(tier, 0.72)) * crownLift;

            pushOuter({
              dx, dz,
              r1: rFlare * 0.48, h1: radius * (0.04 + 0.06 * tier),
              r2: rFlare, h2: hMid,
              r3: rTip, h3: hTip,
              twist: (rand() - 0.5) * 0.14 * radius,
              thick: 0.44 + rand() * 0.50,
              tipR: 1.8 + rand() * 1.7,
              phase: rand() * Math.PI * 2,
              twinkle: 1.1 + rand() * 2.2,
              brightness: 0.62 + 0.38 * (0.5 + 0.5 * dz)
            });
          }

          // Delicate trailing hairline filaments draping below calyx rim
          for (let i = 0; i < 8; i++) {
            const side = i < 3 ? -1 : 1;
            whiskers.push({
              outX: radius * (0.14 + rand() * 0.32) * side,
              dropY: radius * (0.12 + rand() * 0.22),
              curlX: radius * (0.06 + rand() * 0.14) * side,
              phase: rand() * Math.PI * 2,
              hasBead: rand() < 0.55
            });
          }

          // 2-3 ultra-thin sweeping golden-lit tendrils curling downward under the calyx
          for (let i = 0; i < 3; i++) {
            tendrils.push({
              ox: radius * (0.03 + i * 0.02),
              oy: radius * (0.02 + i * 0.015),
              swingX: radius * (0.30 + i * 0.09),
              dropY: radius * (0.36 + i * 0.10),
              targetX: midX - x + radius * (-0.005 + i * 0.012),
              targetY: midY - y - radius * (0.03 - i * 0.03),
              phase: rand() * Math.PI * 2,
              thick: 0.78 - i * 0.12
            });
          }
        } else if (kind === 'major') {
          const tuftCount = 82;
          for (let i = 0; i < tuftCount; i++) {
            const theta = (i / tuftCount) * Math.PI * 2 + (rand() - 0.5) * 0.14;
            const ringBias = 0.25 + 0.75 * Math.sqrt(rand());
            const rTop = radius * (0.24 + 0.12 * ringBias);
            const hTop = radius * (0.34 + 0.14 * rand());
            innerTuft.push({
              dx: Math.cos(theta), dz: Math.sin(theta),
              rMid: rTop * 0.56, rTop, hMid: hTop * 0.54, hTop,
              leanX: tuftLeanX * radius,
              thick: 0.42 + rand() * 0.38, tipR: 1.45 + rand() * 1.1,
              phase: rand() * Math.PI * 2, twinkle: 1.3 + rand() * 2.0,
              brightness: 0.76 + 0.24 * rand()
            });
          }

          const outerCount = 148;
          for (let i = 0; i < outerCount; i++) {
            const theta = (i / outerCount) * Math.PI * 2 + (rand() - 0.5) * 0.12;
            const dx = Math.cos(theta);
            const dz = Math.sin(theta);
            const tier = rand();
            const rFlare = radius * (0.72 + 0.32 * Math.pow(tier, 0.58));
            const rTip = rFlare * (0.86 - 0.08 * rand());
            pushOuter({
              dx, dz,
              r1: rFlare * 0.48, h1: radius * (0.03 + 0.05 * tier),
              r2: rFlare, h2: radius * (0.01 + 0.16 * tier),
              r3: rTip, h3: radius * (0.14 + 0.36 * Math.pow(tier, 0.75)),
              twist: (rand() - 0.5) * 0.12 * radius,
              thick: 0.44 + rand() * 0.44, tipR: 1.65 + rand() * 1.45,
              phase: rand() * Math.PI * 2, twinkle: 1.2 + rand() * 2.1,
              brightness: 0.62 + 0.38 * (0.5 + 0.5 * dz)
            });
          }
        } else if (kind === 'secondary') {
          const tuftCount = 36;
          for (let i = 0; i < tuftCount; i++) {
            const theta = (i / tuftCount) * Math.PI * 2;
            const rTop = radius * (0.24 + 0.12 * rand());
            const hTop = radius * (0.30 + 0.14 * rand());
            innerTuft.push({
              dx: Math.cos(theta), dz: Math.sin(theta),
              rMid: rTop * 0.55, rTop, hMid: hTop * 0.55, hTop, leanX: 0,
              thick: 0.48 + rand() * 0.34, tipR: 1.45 + rand() * 1.0,
              phase: rand() * Math.PI * 2, twinkle: 1.3 + rand() * 1.8, brightness: 0.8
            });
          }

          const outerCount = 96;
          for (let i = 0; i < outerCount; i++) {
            const theta = (i / outerCount) * Math.PI * 2 + (rand() - 0.5) * 0.12;
            const dx = Math.cos(theta);
            const dz = Math.sin(theta);
            const tier = rand();
            const rFlare = radius * (0.70 + 0.34 * tier);
            pushOuter({
              dx, dz,
              r1: rFlare * 0.46, h1: radius * 0.04,
              r2: rFlare, h2: radius * (0.04 + 0.16 * tier),
              r3: rFlare * 0.88, h3: radius * (0.14 + 0.34 * tier),
              twist: (rand() - 0.5) * 0.10 * radius,
              thick: 0.48 + rand() * 0.40, tipR: 1.65 + rand() * 1.35,
              phase: rand() * Math.PI * 2, twinkle: 1.2 + rand() * 2.0,
              brightness: 0.65 + 0.35 * (0.5 + 0.5 * dz)
            });
          }
        } else if (kind === 'cup') {
          const tuftCount = 24;
          for (let i = 0; i < tuftCount; i++) {
            const theta = (i / tuftCount) * Math.PI * 2;
            const rTop = radius * (0.40 + 0.18 * rand());
            const hTop = radius * (0.88 + 0.24 * rand());
            innerTuft.push({
              dx: Math.cos(theta), dz: Math.sin(theta),
              rMid: rTop * 0.72, rTop, hMid: hTop * 0.52, hTop, leanX: 0,
              thick: 0.55 + rand() * 0.32, tipR: 1.2 + rand() * 0.8,
              phase: rand() * Math.PI * 2, twinkle: 1.4 + rand() * 1.8, brightness: 0.9
            });
          }

          const ribCount = cfg.filCount || 34;
          for (let i = 0; i < ribCount; i++) {
            const theta = (i / ribCount) * Math.PI * 2 + (rand() - 0.5) * 0.1;
            const dx = Math.cos(theta);
            const dz = Math.sin(theta);
            const hVar = 0.84 + 0.36 * rand();
            pushOuter({
              dx, dz,
              r1: radius * 0.72, h1: radius * 0.22 * hVar,
              r2: radius * 1.04, h2: radius * 0.66 * hVar,
              r3: radius * 0.76, h3: radius * 1.08 * hVar,
              twist: 0,
              thick: 0.55 + rand() * 0.36, tipR: 1.5 + rand() * 1.0,
              phase: rand() * Math.PI * 2, twinkle: 1.4 + rand() * 2.0,
              brightness: 0.72 + 0.28 * (0.5 + 0.5 * dz)
            });
          }
        } else if (kind === 'bokeh') {
          const count = 38;
          for (let i = 0; i < count; i++) {
            const theta = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.16;
            const dx = Math.cos(theta);
            const dz = Math.sin(theta);
            const tier = rand();
            const rFlare = radius * (0.68 + 0.42 * tier);
            pushOuter({
              dx, dz,
              r1: rFlare * 0.46, h1: radius * 0.05,
              r2: rFlare, h2: radius * (0.06 + 0.20 * tier),
              r3: rFlare * 0.90, h3: radius * (0.18 + 0.38 * tier),
              twist: 0,
              thick: 1.15 + rand() * 0.75, tipR: 4.4 + rand() * 4.0,
              phase: rand() * Math.PI * 2, twinkle: 0.9 + rand() * 1.4,
              brightness: 0.72 + 0.28 * rand()
            });
          }
        } else {
          // 'bokehBud'
          const count = 14;
          for (let i = 0; i < count; i++) {
            const theta = (i / count) * Math.PI * 2;
            const dx = Math.cos(theta);
            const dz = Math.sin(theta);
            pushOuter({
              dx, dz,
              r1: radius * 0.65, h1: radius * 0.24,
              r2: radius * 1.0, h2: radius * 0.62,
              r3: radius * 0.80, h3: radius * 0.96,
              twist: 0,
              thick: 1.1, tipR: 3.4 + rand() * 2.5,
              phase: rand() * Math.PI * 2, twinkle: 1.0 + rand() * 1.3,
              brightness: 0.85
            });
          }
        }

        innerTuft.sort((a, b) => a.dz - b.dz);
        backOuter.sort((a, b) => a.dz - b.dz);
        frontOuter.sort((a, b) => a.dz - b.dz);

        return {
          x, y, baseX, baseY,
          cp1x, cp1y, cp2x, cp2y,
          radius, pitch, roll,
          layer, kind,
          stemWTop, stemWBase, rimSide, hasStem,
          backOuter, innerTuft, frontOuter, whiskers, tendrils,
          windPhase: (x / Math.max(1, coreW)) * 2.2 + rand() * 0.5
        };
      }

      function buildBlade(rand, cfg) {
        const {
          x0, y0, cx, cy, x1, y1,
          width = 3.2,
          hasTipDrop = false,
          dewCount = 0,
          rimSide = -1
        } = cfg;

        const dews = [];
        for (let i = 0; i < dewCount; i++) {
          dews.push({
            u: 0.28 + (i / Math.max(1, dewCount)) * 0.60 + rand() * 0.05,
            phase: rand() * Math.PI * 2
          });
        }

        return {
          x0, y0, cx, cy, x1, y1,
          width, hasTipDrop, dews, rimSide,
          windPhase: (x0 / Math.max(1, coreW)) * 2.2 + rand() * 0.6
        };
      }

      // ======================================================================
      // 5. BUILD PROCEDURAL GARDEN + ATMOSPHERIC SPARKLES
      // ======================================================================
      function buildScene() {
        const rand = mulberry32(20261216);
        layers = [[], [], []];
        blades = [];
        twinkles = [];
        pollen = [];
        fireflies = [];

        const aspect = W / Math.max(1, H);
        if (aspect <= 0.85) {
          stageH = H;
          coreW = W;
          offsetX = 0;
        } else {
          stageH = H;
          coreW = Math.min(W, stageH * 0.62);
          offsetX = (W - coreW) * 0.5;
        }

        // --- LAYER 0: Deep Background Bokeh (~3.2px blur) ---
        layers[0].push(buildFlower(rand, {
          x: mapX(0.94), y: mapY(0.57), baseX: mapX(0.89),
          radius: mapR(0.155), pitchDeg: 26, rollDeg: 10, layer: 0, kind: 'bokeh',
          stemWTop: 2.2, stemWBase: 4.0
        }));
        layers[0].push(buildFlower(rand, {
          x: mapX(0.21), y: mapY(0.65), baseX: mapX(0.17),
          radius: mapR(0.195), pitchDeg: 24, rollDeg: -6, layer: 0, kind: 'bokeh',
          stemWTop: 2.6, stemWBase: 4.8
        }));
        layers[0].push(buildFlower(rand, {
          x: mapX(0.46), y: mapY(0.77), baseX: mapX(0.475),
          radius: mapR(0.205), pitchDeg: 25, rollDeg: 2, layer: 0, kind: 'bokeh',
          stemWTop: 2.6, stemWBase: 4.4
        }));
        layers[0].push(buildFlower(rand, {
          x: mapX(0.024), y: mapY(0.745), baseX: mapX(0.01),
          radius: mapR(0.095), pitchDeg: 22, rollDeg: 8, layer: 0, kind: 'bokeh',
          hasStem: false
        }));
        layers[0].push(buildFlower(rand, {
          x: mapX(0.365), y: mapY(0.858), baseX: mapX(0.35),
          radius: mapR(0.088), pitchDeg: 22, rollDeg: -4, layer: 0, kind: 'bokeh',
          hasStem: false
        }));

        // Deep lower meadow bokeh blooms
        const floorSpots = [
          [0.01, 0.88, 0.072, false], [0.14, 0.97, 0.068, false],
          [0.27, 0.96, 0.088, false], [0.41, 0.97, 0.068, false],
          [0.57, 0.96, 0.074, false], [0.67, 0.95, 0.082, false],
          [0.77, 0.95, 0.070, false], [0.892, 0.925, 0.028, true],
          [0.96, 0.95, 0.065, false]
        ];
        floorSpots.forEach(([nx, ny, nr, hasSt]) => {
          layers[0].push(buildFlower(rand, {
            x: mapX(nx), y: mapY(ny), baseX: mapX(nx),
            radius: mapR(nr), pitchDeg: 22, rollDeg: (rand() - 0.5) * 14,
            layer: 0, kind: 'bokehBud', hasStem: hasSt,
            stemWTop: 1.4, stemWBase: 2.4
          }));
        });

        // --- LAYER 1: Mid-Foreground Soft (~0.7px blur) ---
        layers[1].push(buildFlower(rand, {
          x: mapX(0.86), y: mapY(0.86), baseX: mapX(0.79),
          radius: mapR(0.185), pitchDeg: 26, rollDeg: 6, layer: 1, kind: 'secondary',
          stemWTop: 2.8, stemWBase: 5.2, rimSide: -1
        }));
        layers[1].push(buildFlower(rand, {
          x: mapX(0.09), y: mapY(0.68), baseX: mapX(0.14),
          radius: mapR(0.036), pitchDeg: 18, rollDeg: -10, layer: 1, kind: 'cup',
          filCount: 22, stemWTop: 1.6, stemWBase: 2.8, rimSide: 1
        }));
        layers[1].push(buildFlower(rand, {
          x: mapX(0.66), y: mapY(0.80), baseX: mapX(0.56),
          radius: mapR(0.044), pitchDeg: 16, rollDeg: 12, layer: 1, kind: 'cup',
          filCount: 24, stemWTop: 1.8, stemWBase: 3.2, rimSide: -1
        }));

        // --- LAYER 2: Razor-Sharp Foreground Hero Layer ---
        // Right-Center Hero Bloom (~75%x, 71%y)
        layers[2].push(buildFlower(rand, {
          x: mapX(0.75), y: mapY(0.71), baseX: mapX(0.705),
          radius: mapR(0.245), pitchDeg: 25, rollDeg: 3, tuftLeanX: 0.02,
          layer: 2, kind: 'major',
          stemWTop: 3.2, stemWBase: 6.4, rimSide: -1
        }));

        // Primary Hero Flower (~40%x, 55%y)
        layers[2].push(buildFlower(rand, {
          x: mapX(0.40), y: mapY(0.55),
          midX: mapX(0.312), midY: mapY(0.755),
          baseX: mapX(0.37),
          radius: mapR(0.365), pitchDeg: 24, rollDeg: -6, tuftLeanX: 0.09,
          layer: 2, kind: 'hero',
          stemWTop: 4.8, stemWBase: 10.8, rimSide: 1
        }));

        // Compact Cup Buds (bottom-left ~11%x 80%y, bottom-center ~51%x 88%y)
        layers[2].push(buildFlower(rand, {
          x: mapX(0.11), y: mapY(0.80), baseX: mapX(0.116),
          radius: mapR(0.056), pitchDeg: 18, rollDeg: -2, layer: 2, kind: 'cup',
          filCount: 36, stemWTop: 2.4, stemWBase: 4.4, rimSide: 1
        }));
        layers[2].push(buildFlower(rand, {
          x: mapX(0.51), y: mapY(0.88), baseX: mapX(0.472),
          radius: mapR(0.056), pitchDeg: 18, rollDeg: 6, layer: 2, kind: 'cup',
          filCount: 34, stemWTop: 2.3, stemWBase: 4.2, rimSide: -1
        }));

        // Arching dark grass/leaf blades with golden specular rims
        blades.push(buildBlade(rand, {
          x0: mapX(0.312), y0: mapY(0.825),
          cx: mapX(0.228), cy: mapY(0.745),
          x1: mapX(0.116), y1: mapY(0.700),
          width: 3.6, hasTipDrop: true, dewCount: 1, rimSide: -1
        }));
        blades.push(buildBlade(rand, {
          x0: mapX(0.318), y0: mapY(0.742),
          cx: mapX(0.386), cy: mapY(0.678),
          x1: mapX(0.482), y1: mapY(0.640),
          width: 2.8, hasTipDrop: false, dewCount: 0, rimSide: -1
        }));
        blades.push(buildBlade(rand, {
          x0: mapX(0.04), y0: mapY(1.04),
          cx: mapX(0.115), cy: mapY(0.922),
          x1: mapX(0.246), y1: mapY(0.864),
          width: 3.8, hasTipDrop: true, dewCount: 2, rimSide: -1
        }));
        blades.push(buildBlade(rand, {
          x0: mapX(0.08), y0: mapY(1.04),
          cx: mapX(0.135), cy: mapY(0.962),
          x1: mapX(0.212), y1: mapY(0.918),
          width: 2.6, hasTipDrop: false, dewCount: 1, rimSide: -1
        }));
        blades.push(buildBlade(rand, {
          x0: mapX(0.46), y0: mapY(1.04),
          cx: mapX(0.555), cy: mapY(0.934),
          x1: mapX(0.702), y1: mapY(0.890),
          width: 3.6, hasTipDrop: true, dewCount: 3, rimSide: -1
        }));
        blades.push(buildBlade(rand, {
          x0: mapX(0.485), y0: mapY(1.04),
          cx: mapX(0.558), cy: mapY(0.974),
          x1: mapX(0.655), y1: mapY(0.944),
          width: 2.5, hasTipDrop: false, dewCount: 2, rimSide: -1
        }));

        // Seamless Desktop Wide Wing Extensions
        if (offsetX > 36) {
          const wings = [
            { startX: 0, endX: offsetX, dir: -1 },
            { startX: offsetX + coreW, endX: W, dir: 1 }
          ];
          for (const wing of wings) {
            const wingW = wing.endX - wing.startX;
            const slots = Math.max(1, Math.round(wingW / (coreW * 0.44)));
            for (let s = 0; s < slots; s++) {
              const wx = wing.startX + wingW * ((s + 0.5) / slots);

              layers[0].push(buildFlower(rand, {
                x: wx + (rand() - 0.5) * coreW * 0.14,
                y: mapY(0.62 + rand() * 0.22),
                baseX: wx + (rand() - 0.5) * coreW * 0.10,
                radius: mapR(0.15 + rand() * 0.06),
                pitchDeg: 25, rollDeg: (rand() - 0.5) * 14,
                layer: 0, kind: 'bokeh', stemWTop: 2.2, stemWBase: 4.0
              }));

              layers[1].push(buildFlower(rand, {
                x: wx + (rand() - 0.5) * coreW * 0.12,
                y: mapY(0.76 + rand() * 0.12),
                baseX: wx - wing.dir * coreW * 0.04,
                radius: mapR(0.165 + rand() * 0.04),
                pitchDeg: 25, rollDeg: wing.dir * (4 + rand() * 6),
                layer: 1, kind: 'secondary',
                stemWTop: 2.6, stemWBase: 4.8, rimSide: -wing.dir
              }));

              const isMajorWing = s === 0 && wingW > coreW * 0.24;
              layers[2].push(buildFlower(rand, {
                x: wx + (rand() - 0.5) * coreW * 0.08,
                y: mapY(isMajorWing ? (0.70 + rand() * 0.05) : (0.83 + rand() * 0.07)),
                baseX: wx - wing.dir * coreW * 0.03,
                radius: mapR(isMajorWing ? 0.215 : 0.056),
                pitchDeg: isMajorWing ? 25 : 18,
                rollDeg: wing.dir * (3 + rand() * 6),
                layer: 2, kind: isMajorWing ? 'major' : 'cup',
                filCount: 34,
                stemWTop: isMajorWing ? 3.0 : 2.2,
                stemWBase: isMajorWing ? 5.8 : 4.0,
                rimSide: -wing.dir
              }));

              for (let b = 0; b < 2; b++) {
                const bx = wing.startX + wingW * ((s + b * 0.5 + 0.25) / slots);
                const lean = (b % 2 === 0 ? 1 : -1) * coreW * (0.12 + rand() * 0.10);
                blades.push(buildBlade(rand, {
                  x0: bx, y0: mapY(1.04),
                  cx: bx + lean * 0.45, cy: mapY(0.92 + rand() * 0.04),
                  x1: bx + lean, y1: mapY(0.84 + rand() * 0.08),
                  width: 2.8 + rand() * 1.0,
                  hasTipDrop: rand() < 0.5, dewCount: rand() < 0.6 ? 2 : 1,
                  rimSide: -1
                }));
              }
            }
          }
        }

        // --- ATMOSPHERIC #sparkles LAYER ENTITIES ---
        // 1. 45 Specular 4-Point Tip Twinkles anchored over flower canopy zones
        const canopyZones = [
          { cx: mapX(0.40), cy: mapY(0.49), rx: mapR(0.32), ry: mapR(0.18), count: 22 },
          { cx: mapX(0.75), cy: mapY(0.67), rx: mapR(0.22), ry: mapR(0.12), count: 13 },
          { cx: mapX(0.86), cy: mapY(0.83), rx: mapR(0.15), ry: mapR(0.08), count: 5 },
          { cx: mapX(0.11), cy: mapY(0.79), rx: mapR(0.06), ry: mapR(0.05), count: 2 },
          { cx: mapX(0.51), cy: mapY(0.87), rx: mapR(0.06), ry: mapR(0.05), count: 3 }
        ];
        for (const z of canopyZones) {
          for (let i = 0; i < z.count; i++) {
            const ang = rand() * Math.PI * 2;
            const d = Math.sqrt(rand());
            twinkles.push({
              x: z.cx + Math.cos(ang) * z.rx * d,
              y: z.cy + Math.sin(ang) * z.ry * d,
              size: 5 + rand() * 9,
              speed: 0.55 + rand() * 1.25,
              phase: rand() * Math.PI * 2,
              depth: 0.7 + rand() * 0.6
            });
          }
        }

        // 2. 75 Depth-Sorted Rising Golden Pollen & Embers
        for (let i = 0; i < 75; i++) {
          const isBokeh = i < 24;
          pollen.push({
            x: rand() * W,
            y: H * (0.20 + rand() * 0.80),
            r: isBokeh ? (3.5 + rand() * 5.5) : (1.1 + rand() * 2.2),
            isBokeh,
            vy: (isBokeh ? 5 : 9) + rand() * 14,
            driftAmp: 10 + rand() * 22,
            driftFreq: 0.45 + rand() * 0.65,
            phase: rand() * Math.PI * 2,
            twinkle: 1.0 + rand() * 2.2,
            alpha: isBokeh ? (0.16 + rand() * 0.24) : (0.45 + rand() * 0.50)
          });
        }

        // 3. 7 Dreamy Wandering Golden Fireflies (Lissajous / figure-eight arcs)
        for (let i = 0; i < 7; i++) {
          fireflies.push({
            cx: W * (0.14 + rand() * 0.72),
            cy: H * (0.34 + rand() * 0.50),
            ax: W * (0.08 + rand() * 0.14),
            ay: H * (0.05 + rand() * 0.10),
            fx: 0.18 + rand() * 0.20,
            fy: 0.28 + rand() * 0.24,
            phase: rand() * Math.PI * 2,
            glowFreq: 0.75 + rand() * 0.9,
            r: 4.5 + rand() * 4.0
          });
        }
      }

      // ======================================================================
      // 6. PROCEDURAL GARDEN RENDERING
      // ======================================================================
      function getWind(xNorm, t) {
        return (
          Math.sin(t * 0.72 - xNorm * 2.1) +
          0.42 * Math.sin(t * 1.40 - xNorm * 3.6)
        );
      }

      function drawObsidianStem(c, bx, by, c1x, c1y, c2x, c2y, tx, ty, wBase, wTop, rimSide, alpha) {
        const segs = 14;
        c.lineCap = 'round';
        let px = bx, py = by;
        for (let i = 1; i <= segs; i++) {
          const u = i / segs;
          const nx = evalCubic(bx, c1x, c2x, tx, u);
          const ny = evalCubic(by, c1y, c2y, ty, u);
          const w = wBase + (wTop - wBase) * u;

          const dx = nx - px;
          const dy = ny - py;
          const len = Math.hypot(dx, dy) || 1;
          const perpX = -dy / len;
          const perpY = dx / len;

          // Glossy obsidian core
          c.strokeStyle = '#070400';
          c.lineWidth = w;
          c.beginPath();
          c.moveTo(px, py);
          c.lineTo(nx, ny);
          c.stroke();

          // Primary golden specular rim
          const rOff = rimSide * w * 0.44;
          const litA = alpha * (0.20 + 0.80 * Math.pow(u, 0.75));
          c.strokeStyle = u > 0.65
            ? `rgba(255, 244, 188, ${litA})`
            : `rgba(255, 212, 92, ${litA * 0.92})`;
          c.lineWidth = Math.max(0.85, w * 0.23);
          c.beginPath();
          c.moveTo(px + perpX * rOff, py + perpY * rOff);
          c.lineTo(nx + perpX * rOff, ny + perpY * rOff);
          c.stroke();

          // Secondary warm amber counter-rim
          const sOff = -rimSide * w * 0.43;
          c.strokeStyle = `rgba(218, 132, 22, ${alpha * (0.14 + 0.56 * u)})`;
          c.lineWidth = Math.max(0.65, w * 0.16);
          c.beginPath();
          c.moveTo(px + perpX * sOff, py + perpY * sOff);
          c.lineTo(nx + perpX * sOff, ny + perpY * sOff);
          c.stroke();

          px = nx;
          py = ny;
        }
      }

      function drawBlade(c, bl, t) {
        const wVal = getWind(bl.x0 / Math.max(1, coreW), t);
        const sway = wVal * 6.8;

        const x0 = bl.x0, y0 = bl.y0;
        const cx = bl.cx + sway * 0.45, cy = bl.cy;
        const x1 = bl.x1 + sway, y1 = bl.y1;

        c.save();
        c.lineCap = 'round';

        c.beginPath();
        c.moveTo(x0, y0);
        c.quadraticCurveTo(cx, cy, x1, y1);
        c.strokeStyle = '#070400';
        c.lineWidth = bl.width;
        c.stroke();

        const rimGrad = c.createLinearGradient(x0, y0, x1, y1);
        rimGrad.addColorStop(0.0, 'rgba(255, 198, 72, 0.05)');
        rimGrad.addColorStop(0.35, 'rgba(255, 212, 92, 0.52)');
        rimGrad.addColorStop(0.82, 'rgba(255, 244, 188, 0.92)');
        rimGrad.addColorStop(1.0, 'rgba(255, 255, 240, 0.96)');

        const off = bl.rimSide * bl.width * 0.36;
        c.beginPath();
        c.moveTo(x0, y0 + off * 0.3);
        c.quadraticCurveTo(cx, cy + off, x1, y1);
        c.strokeStyle = rimGrad;
        c.lineWidth = Math.max(0.85, bl.width * 0.32);
        c.stroke();

        c.globalCompositeOperation = 'lighter';
        for (const d of bl.dews) {
          const u = d.u, iu = 1 - u;
          const dx = iu * iu * x0 + 2 * iu * u * cx + u * u * x1;
          const dy = iu * iu * y0 + 2 * iu * u * (cy + off) + u * u * y1;
          const r = 3.1;
          c.globalAlpha = 0.55 + 0.45 * Math.sin(t * 2.1 + d.phase);
          c.drawImage(pearlSprite, dx - r, dy - r, r * 2, r * 2);
        }

        if (bl.hasTipDrop) {
          const r = 5.2;
          c.globalAlpha = 0.76 + 0.24 * Math.sin(t * 1.9 + bl.windPhase);
          c.drawImage(pearlSprite, x1 - r, y1 - r, r * 2, r * 2);
        }
        c.restore();
      }

      function drawFlower(c, fl, t, scaleF, layerAlpha) {
        const wVal = getWind(fl.x / Math.max(1, coreW), t);
        const swayAmp = fl.layer === 2 ? (fl.kind === 'hero' ? 9.5 : 7.0) : (fl.layer === 1 ? 5.2 : 3.2);
        const sway = wVal * swayAmp;

        const bx = fl.baseX, by = fl.baseY;
        const c1x = fl.cp1x + sway * 0.22, c1y = fl.cp1y;
        const c2x = fl.cp2x + sway * 0.68, c2y = fl.cp2y;
        const tx = fl.x + sway, ty = fl.y;

        c.save();
        c.scale(scaleF, scaleF);

        if (fl.hasStem) {
          drawObsidianStem(
            c, bx, by, c1x, c1y, c2x, c2y, tx, ty,
            fl.stemWBase, fl.stemWTop, fl.rimSide,
            fl.layer === 0 ? layerAlpha * 0.70 : layerAlpha
          );
        }

        // Trailing tendrils & lower whiskers
        if (fl.tendrils.length > 0) {
          c.lineCap = 'round';
          for (const td of fl.tendrils) {
            const tw = Math.sin(t * 1.15 + td.phase) * 4.8;
            const sx = tx + td.ox, sy = ty + td.oy;
            const ex = tx + td.targetX + tw * 0.32, ey = ty + td.targetY;
            const tGrad = c.createLinearGradient(sx, sy, ex, ey);
            tGrad.addColorStop(0.0, 'rgba(255, 224, 118, 0.78)');
            tGrad.addColorStop(0.55, 'rgba(232, 140, 22, 0.65)');
            tGrad.addColorStop(1.0, 'rgba(180, 96, 10, 0.16)');
            c.strokeStyle = tGrad;
            c.lineWidth = td.thick;
            c.beginPath();
            c.moveTo(sx, sy);
            c.bezierCurveTo(
              sx + td.swingX + tw, sy + td.dropY * 0.45,
              sx + td.swingX * 0.55 + tw, sy + td.dropY * 0.95,
              ex, ey
            );
            c.stroke();
          }
        }

        if (fl.whiskers.length > 0) {
          c.lineCap = 'round';
          for (const wk of fl.whiskers) {
            const tw = Math.sin(t * 1.4 + wk.phase) * 3.2;
            const ex = tx + wk.outX + wk.curlX + tw;
            const ey = ty + wk.dropY;
            c.strokeStyle = `rgba(232, 138, 22, ${0.42 * layerAlpha})`;
            c.lineWidth = 0.55;
            c.beginPath();
            c.moveTo(tx, ty + 1);
            c.quadraticCurveTo(tx + wk.outX * 0.7, ty + wk.dropY * 0.85, ex, ey);
            c.stroke();
            if (wk.hasBead) {
              c.save();
              c.globalCompositeOperation = 'lighter';
              c.globalAlpha = 0.62 * layerAlpha;
              const r = 2.6;
              c.drawImage(pearlSprite, ex - r, ey - r, r * 2, r * 2);
              c.restore();
            }
          }
        }

        const dynRoll = fl.roll + sway * 0.0028;
        const cRoll = Math.cos(dynRoll), sRoll = Math.sin(dynRoll);
        const cPitch = Math.cos(fl.pitch), sPitch = Math.sin(fl.pitch);

        const projX = (lx, ly, lz) => {
          const sy0 = -(ly * cPitch - lz * sPitch);
          return tx + lx * cRoll - sy0 * sRoll;
        };
        const projY = (lx, ly, lz) => {
          const sy0 = -(ly * cPitch - lz * sPitch);
          return ty + lx * sRoll + sy0 * cRoll;
        };

        // Dark fluted V-calyx cup
        if (fl.layer >= 1) {
          const cw = fl.kind === 'hero' ? 14 : (fl.kind === 'major' ? 10 : 6.2);
          const ch = fl.kind === 'hero' ? 16 : (fl.kind === 'major' ? 11 : 7.5);
          c.save();
          c.translate(tx, ty);
          c.rotate(dynRoll);
          c.fillStyle = '#080400';
          c.beginPath();
          c.moveTo(-cw * 0.34, ch * 0.42);
          c.quadraticCurveTo(-cw * 0.85, -ch * 0.20, -cw, -ch * 0.62);
          c.lineTo(cw, -ch * 0.62);
          c.quadraticCurveTo(cw * 0.85, -ch * 0.20, cw * 0.34, ch * 0.42);
          c.closePath();
          c.fill();
          c.strokeStyle = `rgba(255, 212, 92, ${0.68 * layerAlpha})`;
          c.lineWidth = 0.9;
          c.stroke();
          c.restore();
        }

        // Additive luminous fiber-optic passes
        c.globalCompositeOperation = 'lighter';
        c.lineCap = 'round';
        const tipImg = fl.layer === 0 ? bokehSprite : pearlSprite;

        const drawOuterSet = (list) => {
          for (const f of list) {
            const flut = Math.sin(t * 1.25 + f.phase + fl.windPhase) * 0.036;
            const cF = Math.cos(flut), sF = Math.sin(flut);
            const dx = f.dx * cF - f.dz * sF;
            const dz = f.dx * sF + f.dz * cF;

            const offX = -dz * f.twist;
            const offZ = dx * f.twist;

            const x1 = projX(dx * f.r1, f.h1, dz * f.r1);
            const y1 = projY(dx * f.r1, f.h1, dz * f.r1);
            const x2 = projX(dx * f.r2 + offX * 0.6, f.h2, dz * f.r2 + offZ * 0.6);
            const y2 = projY(dx * f.r2 + offX * 0.6, f.h2, dz * f.r2 + offZ * 0.6);
            const x3 = projX(dx * f.r3 + offX, f.h3, dz * f.r3 + offZ);
            const y3 = projY(dx * f.r3 + offX, f.h3, dz * f.r3 + offZ);

            const pulse = 0.74 + 0.26 * Math.sin(t * f.twinkle + f.phase);
            const a = layerAlpha * f.brightness * (fl.kind === 'cup' ? 0.66 : 0.56);

            c.strokeStyle = fl.kind === 'cup'
              ? `rgba(255, 208, 72, ${a})`
              : (f.dz >= 0
                ? `rgba(255, 198, 54, ${a})`
                : `rgba(244, 152, 22, ${a * 0.88})`);
            c.lineWidth = f.thick;
            c.beginPath();
            c.moveTo(tx, ty);
            c.bezierCurveTo(x1, y1, x2, y2, x3, y3);
            c.stroke();

            const tr = f.tipR * (fl.layer === 0 ? 1.55 : 1.75);
            c.globalAlpha = clamp(layerAlpha * pulse * (fl.layer === 0 ? 0.85 : 0.96), 0, 1);
            c.drawImage(tipImg, x3 - tr, y3 - tr, tr * 2, tr * 2);
            c.globalAlpha = 1.0;
          }
        };

        // 1. Back outer chalice
        drawOuterSet(fl.backOuter);

        // 2. Incandescent white-gold heart
        const heartR = fl.radius * (fl.kind === 'hero' ? 0.44 : fl.kind === 'bokeh' ? 0.68 : fl.kind === 'cup' ? 0.74 : 0.48);
        const hx = projX(fl.kind === 'hero' ? fl.radius * 0.04 : 0, fl.radius * 0.16, 0);
        const hy = projY(fl.kind === 'hero' ? fl.radius * 0.04 : 0, fl.radius * 0.16, 0);
        c.globalAlpha = clamp(layerAlpha * (0.88 + 0.12 * Math.sin(t * 1.6 + fl.windPhase)), 0, 1);
        c.drawImage(heartSprite, hx - heartR, hy - heartR, heartR * 2, heartR * 2);
        c.globalAlpha = 1.0;

        // 3. Dense upright cylindrical inner tuft
        if (fl.innerTuft.length > 0) {
          for (const f of fl.innerTuft) {
            const flut = Math.sin(t * 1.4 + f.phase + fl.windPhase) * 0.022;
            const cF = Math.cos(flut), sF = Math.sin(flut);
            const dx = f.dx * cF - f.dz * sF;
            const dz = f.dx * sF + f.dz * cF;

            const mx = projX(dx * f.rMid + f.leanX * 0.45, f.hMid, dz * f.rMid);
            const my = projY(dx * f.rMid + f.leanX * 0.45, f.hMid, dz * f.rMid);
            const ex = projX(dx * f.rTop + f.leanX, f.hTop, dz * f.rTop);
            const ey = projY(dx * f.rTop + f.leanX, f.hTop, dz * f.rTop);

            const pulse = 0.72 + 0.28 * Math.sin(t * f.twinkle + f.phase);
            c.strokeStyle = `rgba(255, 224, 96, ${0.56 * layerAlpha * f.brightness})`;
            c.lineWidth = f.thick;
            c.beginPath();
            c.moveTo(tx, ty);
            c.quadraticCurveTo(mx, my, ex, ey);
            c.stroke();

            const tr = f.tipR * 1.65;
            c.globalAlpha = clamp(layerAlpha * pulse * 0.94, 0, 1);
            c.drawImage(pearlSprite, ex - tr, ey - tr, tr * 2, tr * 2);
            c.globalAlpha = 1.0;
          }
        }

        // 4. Front outer chalice
        drawOuterSet(fl.frontOuter);

        c.restore();
      }

      let skyGrad = null;
      let floorGrad = null;
      let bgFrameToggle = 0;

      function renderSceneCanvas() {
        // Layer 0: Deep Background Bokeh (softened via 0.22x bilinear upscale — no GPU blur stall)
        if ((bgFrameToggle++ & 1) === 0 || !skyGrad) {
          bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
          for (const fl of layers[0]) {
            drawFlower(bgCtx, fl, simTime, BG_SCALE, 0.78);
          }
        }

        // Layer 1: Mid-Foreground Soft (softened via 0.44x bilinear upscale)
        midCtx.clearRect(0, 0, midCanvas.width, midCanvas.height);
        for (const fl of layers[1]) {
          drawFlower(midCtx, fl, simTime, MID_SCALE, 0.92);
        }

        // Cached pitch-black #050300 -> #000000 night sky
        sceneCtx.setTransform(1, 0, 0, 1, 0, 0);
        if (!skyGrad) {
          skyGrad = sceneCtx.createLinearGradient(0, 0, 0, sceneCanvas.height * 0.44);
          skyGrad.addColorStop(0.0, '#050300');
          skyGrad.addColorStop(1.0, '#000000');
        }
        sceneCtx.fillStyle = skyGrad;
        sceneCtx.fillRect(0, 0, sceneCanvas.width, sceneCanvas.height);

        // Cached warm golden out-of-focus meadow floor glow along bottom 16%
        if (!floorGrad) {
          floorGrad = sceneCtx.createLinearGradient(0, sceneCanvas.height * 0.84, 0, sceneCanvas.height);
          floorGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
          floorGrad.addColorStop(0.65, 'rgba(62, 28, 0, 0.24)');
          floorGrad.addColorStop(1.0, 'rgba(92, 42, 0, 0.36)');
        }
        sceneCtx.fillStyle = floorGrad;
        sceneCtx.fillRect(0, sceneCanvas.height * 0.84, sceneCanvas.width, sceneCanvas.height * 0.16);

        sceneCtx.imageSmoothingEnabled = true;
        sceneCtx.imageSmoothingQuality = 'medium';

        // Smooth bilinear upscale passes (replaces expensive full-canvas blur filters)
        sceneCtx.drawImage(bgCanvas, 0, 0, sceneCanvas.width, sceneCanvas.height);
        sceneCtx.drawImage(midCanvas, 0, 0, sceneCanvas.width, sceneCanvas.height);

        // Layer 2: Razor-Sharp Foreground
        sceneCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
        for (const bl of blades) {
          drawBlade(sceneCtx, bl, simTime);
        }
        for (const fl of layers[2]) {
          drawFlower(sceneCtx, fl, simTime, 1.0, 1.0);
        }
      }

      // ======================================================================
      // 7. ATMOSPHERIC #sparkles CANVAS RENDERING
      // ======================================================================
      function renderSparkles(dt) {
        sparkCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
        sparkCtx.clearRect(0, 0, W, H);
        sparkCtx.save();
        sparkCtx.globalCompositeOperation = 'lighter';

        const px = 0;
        const py = 0;

        // 1. Subtle Volumetric Vertical Light Haze Veil rising from flower hearts
        const veilAlpha = 0.032 + 0.016 * Math.sin(simTime * 0.55);
        const vx1 = mapX(0.41) + px * 0.5 + Math.sin(simTime * 0.32) * 14;
        const vy1 = mapY(0.56) + py * 0.5;
        const vGrad1 = sparkCtx.createRadialGradient(vx1, vy1, 0, vx1, vy1 - H * 0.14, coreW * 0.42);
        vGrad1.addColorStop(0.0, `rgba(255, 198, 76, ${veilAlpha * 1.4})`);
        vGrad1.addColorStop(0.55, `rgba(255, 152, 24, ${veilAlpha * 0.6})`);
        vGrad1.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
        sparkCtx.fillStyle = vGrad1;
        sparkCtx.fillRect(0, 0, W, H);

        // 2. 45 Specular 4-Point Tip Twinkles
        for (const tw of twinkles) {
          const wave = Math.sin(simTime * tw.speed + tw.phase);
          if (wave <= 0.12) continue;
          const intensity = Math.pow((wave - 0.12) / 0.88, 2.2);
          const r = tw.size * (0.55 + 0.65 * intensity);
          const x = tw.x + px * tw.depth;
          const y = tw.y + py * tw.depth;
          sparkCtx.globalAlpha = intensity * 0.92;
          sparkCtx.drawImage(starSprite, x - r, y - r, r * 2, r * 2);
        }

        // 3. 75 Rising Golden Pollen & Embers
        for (const p of pollen) {
          p.y -= p.vy * dt;
          if (p.y < -20) {
            p.y = H + 12;
            p.x = Math.random() * W;
          }
          const x = p.x + Math.sin(simTime * p.driftFreq + p.phase) * p.driftAmp + px * (p.isBokeh ? 0.4 : 1.1);
          const y = p.y + py * (p.isBokeh ? 0.4 : 1.1);
          const fadeTop = smoothstep(0, H * 0.22, p.y);
          const fadeBot = smoothstep(H + 10, H * 0.88, p.y);
          const twk = 0.55 + 0.45 * Math.sin(simTime * p.twinkle + p.phase);
          sparkCtx.globalAlpha = clamp(p.alpha * fadeTop * fadeBot * twk, 0, 1);
          const img = p.isBokeh ? bokehSprite : pearlSprite;
          const r = p.r * (p.isBokeh ? 1.8 : 2.1);
          sparkCtx.drawImage(img, x - r, y - r, r * 2, r * 2);
        }

        // 4. 7 Dreamy Wandering Golden Fireflies (Lissajous / figure-eight arcs)
        for (const ff of fireflies) {
          const x = ff.cx + Math.sin(simTime * ff.fx + ff.phase) * ff.ax + px * 1.25;
          const y = ff.cy + Math.sin(simTime * ff.fy + ff.phase * 1.6) * ff.ay + py * 1.25;
          const breath = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(simTime * ff.glowFreq + ff.phase), 1.6);
          const haloR = ff.r * 2.6;
          sparkCtx.globalAlpha = breath * 0.42;
          sparkCtx.drawImage(bokehSprite, x - haloR, y - haloR, haloR * 2, haloR * 2);
          sparkCtx.globalAlpha = breath * 0.96;
          sparkCtx.drawImage(pearlSprite, x - ff.r, y - ff.r, ff.r * 2, ff.r * 2);
        }

        sparkCtx.restore();
      }

      // ======================================================================
      // 8. LIGHTWEIGHT, SELF-RUNNING GARDEN ANIMATION
      // ======================================================================
      const mobileQuery = window.matchMedia('(max-width: 700px)');
      const targetFps = () => mobileQuery.matches ? 45 : 60;
      let frameInterval = 1000 / targetFps();

      function frame(now) {
        if (!running) return;

        if (!lastNow) lastNow = now;
        const elapsed = now - lastNow;
        if (elapsed < frameInterval) {
          rafId = requestAnimationFrame(frame);
          return;
        }

        const dt = Math.min(0.06, elapsed / 1000);
        lastNow = now;
        simTime += dt * (reduceMotion ? 0.45 : 1);

        renderSceneCanvas();
        renderSparkles(dt);
        rafId = requestAnimationFrame(frame);
      }

      function startAnimation() {
        if (running || !inViewport || document.hidden) return;
        running = true;
        lastNow = 0;
        rafId = requestAnimationFrame(frame);
      }

      function stopAnimation() {
        running = false;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
      }

      // ======================================================================
      // 9. RESPONSIVE CANVAS SIZING â€” NO TOUCH, PHOTO OR UI CONTROLS
      // ======================================================================
      function resize() {
        // Keep mobile fill-rate low to avoid unnecessary GPU/battery load.
        DPR = mobileQuery.matches
          ? 1
          : Math.min(window.devicePixelRatio || 1, 1.35);

        const rect = stage.getBoundingClientRect();
        W = Math.max(1, Math.floor(rect.width));
        H = Math.max(1, Math.floor(rect.height));

        sceneCanvas.width = Math.floor(W * DPR);
        sceneCanvas.height = Math.floor(H * DPR);
        sparkCanvas.width = Math.floor(W * DPR);
        sparkCanvas.height = Math.floor(H * DPR);

        bgCanvas.width = Math.max(1, Math.floor(W * BG_SCALE));
        bgCanvas.height = Math.max(1, Math.floor(H * BG_SCALE));
        midCanvas.width = Math.max(1, Math.floor(W * MID_SCALE));
        midCanvas.height = Math.max(1, Math.floor(H * MID_SCALE));

        frameInterval = 1000 / targetFps();
        skyGrad = null;
        floorGrad = null;
        bgFrameToggle = 0;
        buildScene();
        renderSceneCanvas();
        renderSparkles(0);
      }

      window.addEventListener('resize', resize, { passive: true });

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) stopAnimation();
        else startAnimation();
      });

      // Stop rendering while the section is far outside the viewport.
      if ('IntersectionObserver' in window) {
        const visibilityObserver = new IntersectionObserver((entries) => {
          inViewport = entries.some(entry => entry.isIntersecting);
          if (inViewport) startAnimation();
          else stopAnimation();
        }, { threshold: 0.02 });
        visibilityObserver.observe(stage);
      }

      function initGarden() {
        resize();
        startAnimation();
      }

      if (document.readyState === 'complete') initGarden();
      else window.addEventListener('load', initGarden, { once: true });
    })();
