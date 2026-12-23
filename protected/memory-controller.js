(() => {
  'use strict';

  const CONFIG = window.MEMORY_CONFIG;
  if (!CONFIG) return;

  const STATES = Object.freeze({
    GALAXY_IDLE: 'GALAXY_IDLE',
    IMAGE_DECODING: 'IMAGE_DECODING',
    IMAGE_VISIBLE: 'IMAGE_VISIBLE',
    VIDEO_DECODING: 'VIDEO_DECODING',
    VIDEO_PLAYING: 'VIDEO_PLAYING',
    GALAXY_RETURN: 'GALAXY_RETURN'
  });

  const IDLE_MS = typeof window.MEMORY_IDLE_TIMEOUT_MS === 'number'
    ? window.MEMORY_IDLE_TIMEOUT_MS
    : (CONFIG.idleTimeoutMs || 5000);

  class MemoryPortalController {
    constructor() {
      this.section = document.getElementById('galaxy-section');
      this.portal = document.getElementById('memory-portal');
      if (!this.section || !this.portal) return;

      this.state = STATES.GALAXY_IDLE;
      this.currentIndex = 0;
      this.transitionToken = 0;

      // Timer state (single managed timeout)
      this.timerId = 0;
      this.countdownRaf = 0;
      this.timerDeadline = 0;
      this.timerRemaining = IDLE_MS;
      this.timerPaused = false;

      // DOM refs
      this.ctaWrap = this.portal.querySelector('.mp-cta-wrap');
      this.startBtn = this.portal.querySelector('#mp-start-btn');
      this.backdrop = this.portal.querySelector('.mp-backdrop');
      this.stage = this.portal.querySelector('.mp-stage');
      this.frame = this.portal.querySelector('.mp-frame');
      this.imgEl = this.portal.querySelector('#mp-image');
      this.fallbackEl = this.portal.querySelector('#mp-fallback');
      this.fallbackTitle = this.portal.querySelector('#mp-fallback-title');
      this.fallbackSub = this.portal.querySelector('#mp-fallback-sub');
      this.videoEl = this.portal.querySelector('#mp-video');
      this.playFallbackBtn = this.portal.querySelector('#mp-video-play-fallback');
      this.closeBtn = this.portal.querySelector('#mp-close-btn');
      this.labelEl = this.portal.querySelector('#mp-label');
      this.captionEl = this.portal.querySelector('#mp-caption');
      this.controlsEl = this.portal.querySelector('.mp-controls');
      this.nextBtn = this.portal.querySelector('#mp-next-btn');
      this.countdownEl = this.portal.querySelector('#mp-countdown');
      this.countdownBar = this.portal.querySelector('#mp-countdown-fill');
      this.countdownText = this.portal.querySelector('#mp-countdown-text');
      this.statusEl = this.portal.querySelector('#mp-sr-status');
      this.canvas = this.portal.querySelector('#mp-decoder-canvas');

      this.decoder = new window.MemoryDecoder(this.canvas);
      this.activeImg = null;
      this.inSection = true;
      this._videoHasSrc = false;
      this._wasPlayingBeforeHide = false;
      this._finalVideoTransitionFired = false;

      this._bindEvents();
      this._resize();
      this._setState(STATES.GALAXY_IDLE);
    }

    _bindEvents() {
      if (this.startBtn) {
        this.startBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.state !== STATES.GALAXY_IDLE) return;
          this.currentIndex = 0;
          this._beginImageDecode(0);
        });
      }

      if (this.nextBtn) {
        this.nextBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.state !== STATES.IMAGE_VISIBLE) return;
          this._clearIdleTimer();

          if (this.currentIndex >= CONFIG.memories.length - 1) {
            this._beginVideoDecode();
          } else {
            this.currentIndex += 1;
            this._beginImageDecode(this.currentIndex);
          }
        });
      }

      if (this.closeBtn) {
        this.closeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.state === STATES.GALAXY_IDLE || this.state === STATES.GALAXY_RETURN) return;
          this._beginGalaxyReturn();
        });
      }

      if (this.playFallbackBtn) {
        this.playFallbackBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!this.videoEl) return;
          this.videoEl.play().then(() => {
            this.playFallbackBtn.hidden = true;
            this.videoEl.focus({ preventScroll: true });
          }).catch(() => {});
        });
      }

      if (this.videoEl) {
        const hideFallbackOnPlay = () => {
          if (this.playFallbackBtn && !this.playFallbackBtn.hidden) {
            this.playFallbackBtn.hidden = true;
          }
        };
        this.videoEl.addEventListener('play', hideFallbackOnPlay);
        this.videoEl.addEventListener('playing', hideFallbackOnPlay);

        this.videoEl.addEventListener('ended', () => {
          this._wasPlayingBeforeHide = false;
          if (this.state === STATES.VIDEO_PLAYING) {
            this._beginGalaxyReturn({ afterFinalVideo: true });
          }
        });

        this.videoEl.addEventListener('error', () => {
          if (this.state === STATES.VIDEO_DECODING) {
            this.videoLoadError = true;
          } else if (this.state === STATES.VIDEO_PLAYING) {
            this._showVideoFallbackState();
          }
        });

        this.videoEl.addEventListener('loadedmetadata', () => {
          if (this.videoEl.videoWidth && this.videoEl.videoHeight && (this.state === STATES.VIDEO_DECODING || this.state === STATES.VIDEO_PLAYING)) {
            const natRatio = this.videoEl.videoWidth / this.videoEl.videoHeight;
            this.frame.style.aspectRatio = `${this.videoEl.videoWidth} / ${this.videoEl.videoHeight}`;
            if (Math.abs(natRatio - 16 / 9) > 0.05) {
              this.frame.classList.remove('is-video');
            }
          }
          this._syncDecoderBox();
        });
      }

      if ('ResizeObserver' in window && this.frame) {
        new ResizeObserver(() => {
          if (this.state !== STATES.GALAXY_IDLE) {
            this._syncDecoderBox();
          }
        }).observe(this.frame);
      }

      window.addEventListener('resize', () => this._resize(), { passive: true });

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this._pauseIdleTimer();
          this.decoder.pause();
          if (this.state === STATES.VIDEO_PLAYING && this.videoEl && !this.videoEl.paused) {
            this.videoEl.pause();
            this._wasPlayingBeforeHide = true;
          }
        } else {
          this.decoder.resume();
          this._resumeIdleTimer();
          if (this.state === STATES.VIDEO_PLAYING && this._wasPlayingBeforeHide && this.videoEl) {
            this._wasPlayingBeforeHide = false;
            this.videoEl.play().catch(() => {
              if (this.playFallbackBtn) this.playFallbackBtn.hidden = false;
            });
          }
        }
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.state !== STATES.GALAXY_IDLE && this.state !== STATES.GALAXY_RETURN) {
          this._beginGalaxyReturn();
        }
      });

      if ('IntersectionObserver' in window) {
        new IntersectionObserver((entries) => {
          const visible = entries.some((entry) => entry.isIntersecting);
          this.inSection = visible;
          if (!visible && this.state !== STATES.GALAXY_IDLE) {
            this._resetImmediate();
          }
        }, { threshold: 0.05 }).observe(this.section);
      }
    }

    _resize() {
      const rect = this.portal.getBoundingClientRect();
      this.decoder.resize(rect.width, rect.height);
      this._syncDecoderBox();
    }

    _syncDecoderBox() {
      if (!this.frame) return;
      const pRect = this.portal.getBoundingClientRect();
      const fRect = this.frame.getBoundingClientRect();
      if (fRect.width > 20 && fRect.height > 20) {
        this.decoder.setBox(
          fRect.left - pRect.left,
          fRect.top - pRect.top,
          fRect.width,
          fRect.height
        );
      } else {
        const w = Math.min(pRect.width * 0.84, 680);
        const h = Math.min(pRect.height * 0.56, 460);
        this.decoder.setBox((pRect.width - w) * 0.5, (pRect.height - h) * 0.48, w, h);
      }
    }

    _setState(nextState) {
      this.state = nextState;
      this.portal.dataset.state = nextState;
      this._renderState();
    }

    _renderState() {
      const isIdle = this.state === STATES.GALAXY_IDLE;
      const isDecodingImg = this.state === STATES.IMAGE_DECODING;
      const isImgVisible = this.state === STATES.IMAGE_VISIBLE;
      const isDecodingVid = this.state === STATES.VIDEO_DECODING;
      const isVidPlaying = this.state === STATES.VIDEO_PLAYING;
      const isReturning = this.state === STATES.GALAXY_RETURN;

      if (this.section) {
        this.section.classList.toggle('is-portal-open', !isIdle && !isReturning);
      }

      if (this.startBtn) {
        this.startBtn.disabled = !isIdle;
      }
      if (!isIdle && this.ctaWrap && document.activeElement && this.ctaWrap.contains(document.activeElement)) {
        document.activeElement.blur();
      }
      if (this.ctaWrap) {
        this.ctaWrap.classList.toggle('is-hidden', !isIdle);
        this.ctaWrap.setAttribute('aria-hidden', String(!isIdle));
      }

      const activeOverlay = !isIdle;
      if (this.backdrop) {
        this.backdrop.classList.toggle('is-active', activeOverlay && !isReturning);
      }
      if (this.nextBtn) {
        this.nextBtn.disabled = !isImgVisible;
      }
      if ((isIdle || isReturning) && this.stage && document.activeElement && this.stage.contains(document.activeElement)) {
        document.activeElement.blur();
      }
      if (this.stage) {
        this.stage.classList.toggle('is-active', activeOverlay && !isReturning);
        this.stage.classList.toggle('is-returning', isReturning);
        this.stage.setAttribute('aria-hidden', String(isIdle || isReturning));
      }

      const showMeta = isImgVisible || isVidPlaying;
      if (this.controlsEl) {
        this.controlsEl.classList.toggle('is-visible', isImgVisible);
      }
      if (this.countdownEl) {
        this.countdownEl.classList.toggle('is-visible', isImgVisible);
      }
      if (this.closeBtn) {
        this.closeBtn.classList.toggle('is-visible', showMeta);
        this.closeBtn.disabled = !showMeta;
      }

      if (isDecodingImg || isDecodingVid) {
        this.frame.classList.remove('is-revealed');
      }
    }

    _announce(text) {
      if (this.statusEl) {
        this.statusEl.textContent = text;
      }
    }

    async _beginImageDecode(index) {
      const token = ++this.transitionToken;
      this._clearIdleTimer();
      this.decoder.cancel();

      const item = CONFIG.memories[index];
      if (!item) {
        this._beginGalaxyReturn();
        return;
      }

      this.currentIndex = index;
      this._wasPlayingBeforeHide = false;
      this._setState(STATES.IMAGE_DECODING);
      this._announce(`Revealing ${item.label}`);

      // Reset media elements
      this.frame.classList.remove('is-video');
      this.videoEl.hidden = true;
      this.videoEl.classList.remove('is-ready');
      this.videoEl.pause();
      if (this._videoHasSrc) {
        this.videoEl.removeAttribute('src');
        this.videoEl.load();
        this._videoHasSrc = false;
      }
      this.playFallbackBtn.hidden = true;
      this.imgEl.hidden = false;
      this.imgEl.classList.remove('is-ready');
      this.fallbackEl.hidden = true;

      this.labelEl.textContent = item.label;
      this.captionEl.textContent = item.caption || '';
      const isLast = index >= CONFIG.memories.length - 1;
      this.nextBtn.textContent = isLast ? CONFIG.cta.finalButtonText : CONFIG.cta.nextButtonText;

      // Start the 1800ms cosmic ASCII decode animation IMMEDIATELY on click,
      // while fetching + decrypting the compact .bin vault file in parallel inside the animation window!
      this.frame.classList.remove('is-fallback');
      this.frame.style.width = '';
      this.frame.style.aspectRatio = '4 / 3';
      this.activeImg = null;
      this._resize();

      const decryptAndLoad = (async () => {
        let resolvedUrl = item.src;
        if (window.MemoryVault && window.MemoryVault.isVaultPath(item.src)) {
          const entry = await window.MemoryVault.getMedia(item.src);
          resolvedUrl = entry.url;
        }
        const res = await this.decoder.preloadImage(resolvedUrl);
        if (res.status === 'ready' && res.img) {
          return { ok: true, url: resolvedUrl, res };
        }
        return { ok: false };
      })().catch(() => ({ ok: false }));

      // Warm next image + lazily warm final video starting from Memory 07
      if (window.MemoryVault) {
        if (index + 1 < CONFIG.memories.length && window.MemoryVault.isVaultPath(CONFIG.memories[index + 1].src)) {
          window.MemoryVault.preload(CONFIG.memories[index + 1].src);
        }
        if (index >= CONFIG.memories.length - 3 && window.MemoryVault.isVaultPath(CONFIG.finalVideo.src)) {
          window.MemoryVault.preload(CONFIG.finalVideo.src);
        }
      }

      let prepared = null;
      let revealRequested = false;
      let completeRequested = false;

      const applyImageResult = () => {
        if (!prepared || token !== this.transitionToken) return;
        if (prepared.ok) {
          this.activeImg = prepared.res.img;
          this.frame.classList.remove('is-fallback');
          this.imgEl.hidden = false;
          this.imgEl.src = prepared.url;
          this.imgEl.alt = item.alt || item.label;
          this.frame.style.aspectRatio = `${prepared.res.natW} / ${prepared.res.natH}`;
          this.fallbackEl.hidden = true;
          this.frame.classList.add('is-revealed');
          this.imgEl.classList.add('is-ready');
        } else {
          this.activeImg = null;
          this.frame.classList.add('is-fallback');
          this.imgEl.hidden = true;
          this.imgEl.removeAttribute('src');
          this.frame.style.aspectRatio = '4 / 3';
          this.fallbackTitle.textContent = item.label;
          this.fallbackSub.textContent = 'Serve over HTTP/HTTPS (GitHub Pages, Vercel, or localhost) to unlock encrypted memory.';
          this.fallbackEl.hidden = false;
          this.frame.classList.add('is-revealed');
        }
      };

      const finishReveal = () => {
        if (token !== this.transitionToken || this.state !== STATES.IMAGE_DECODING) return;
        applyImageResult();
        this._setState(STATES.IMAGE_VISIBLE);
        this._startIdleTimer();
        if (this.nextBtn) this.nextBtn.focus({ preventScroll: true });
      };

      decryptAndLoad.then((out) => {
        if (token !== this.transitionToken) return;
        prepared = out;
        if (out.ok) {
          this.frame.style.aspectRatio = `${out.res.natW} / ${out.res.natH}`;
        }
        if (completeRequested) {
          finishReveal();
        } else if (revealRequested) {
          applyImageResult();
        }
      });

      this.decoder.startDecode({
        img: null,
        duration: CONFIG.revealDurationMs || 1800,
        seed: item.id,
        onRevealReady: () => {
          if (token !== this.transitionToken) return;
          revealRequested = true;
          if (prepared) {
            applyImageResult();
          }
        },
        onComplete: () => {
          if (token !== this.transitionToken || this.state !== STATES.IMAGE_DECODING) return;
          completeRequested = true;
          if (prepared) {
            finishReveal();
          }
        }
      });
    }

    async _beginVideoDecode() {
      const token = ++this.transitionToken;
      this._clearIdleTimer();
      this.decoder.cancel();

      this._wasPlayingBeforeHide = false;
      this._setState(STATES.VIDEO_DECODING);
      this._announce('Revealing Final Memory video');

      this.imgEl.hidden = true;
      this.imgEl.classList.remove('is-ready');
      this.imgEl.removeAttribute('src');
      this.fallbackEl.hidden = true;
      this.playFallbackBtn.hidden = true;
      this.frame.classList.remove('is-fallback');
      this.frame.classList.add('is-video');
      this.videoLoadError = false;

      this.labelEl.textContent = CONFIG.finalVideo.label || 'Final Memory';
      this.captionEl.textContent = CONFIG.finalVideo.caption || '';

      // Start the 1800ms cosmic ASCII decode animation IMMEDIATELY while decrypting
      // the compact 26.25 MB binary video vault file in parallel!
      this.frame.style.aspectRatio = '16 / 9';
      this.frame.style.width = '';
      this.videoEl.classList.remove('is-ready');
      this.videoEl.hidden = false;
      this.videoEl.loop = false;
      this.videoEl.muted = false;
      this.videoEl.controls = true;
      this.videoEl.playsInline = true;
      this._resize();

      let videoPrepared = null;
      let revealRequested = false;
      let completeRequested = false;

      const startVideoPlayback = () => {
        if (token !== this.transitionToken || this.state !== STATES.VIDEO_PLAYING) return;
        if (!videoPrepared || !videoPrepared.ok) {
          this._showVideoFallbackState();
          return;
        }
        this.videoEl.classList.add('is-ready');
        this.frame.classList.add('is-revealed');
        const playPromise = this.videoEl.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise.then(() => {
            if (token !== this.transitionToken) return;
            this.playFallbackBtn.hidden = true;
          }).catch(() => {
            if (token !== this.transitionToken) return;
            if (this.videoLoadError || this.videoEl.error) {
              this._showVideoFallbackState();
            } else {
              this.playFallbackBtn.hidden = false;
              this.playFallbackBtn.focus({ preventScroll: true });
            }
          });
        }
      };

      const rawSrc = CONFIG.finalVideo.src;
      const vidPromise = (async () => {
        let videoUrl = rawSrc;
        if (window.MemoryVault && window.MemoryVault.isVaultPath(rawSrc)) {
          const entry = await window.MemoryVault.getMedia(rawSrc);
          videoUrl = entry.url;
        }
        if (token !== this.transitionToken) return { ok: false };
        this.videoEl.src = videoUrl;
        this._videoHasSrc = true;
        this.videoEl.load();
        return { ok: true, url: videoUrl };
      })().catch(() => ({ ok: false }));

      vidPromise.then((out) => {
        if (token !== this.transitionToken) return;
        videoPrepared = out;
        if (!out.ok) this.videoLoadError = true;
        if (completeRequested) {
          this._setState(STATES.VIDEO_PLAYING);
          startVideoPlayback();
        } else if (revealRequested) {
          this.frame.classList.add('is-revealed');
          if (out.ok && !this.videoLoadError) this.videoEl.classList.add('is-ready');
          else this._showVideoFallbackState();
        }
      });

      this.decoder.startDecode({
        img: null,
        duration: CONFIG.revealDurationMs || 1800,
        seed: 99,
        onRevealReady: () => {
          if (token !== this.transitionToken) return;
          revealRequested = true;
          if (videoPrepared) {
            this.frame.classList.add('is-revealed');
            if (videoPrepared.ok && !this.videoLoadError) {
              this.videoEl.classList.add('is-ready');
            } else {
              this._showVideoFallbackState();
            }
          }
        },
        onComplete: () => {
          if (token !== this.transitionToken || this.state !== STATES.VIDEO_DECODING) return;
          completeRequested = true;
          if (videoPrepared) {
            this._setState(STATES.VIDEO_PLAYING);
            startVideoPlayback();
          }
        }
      });
    }

    _showVideoFallbackState() {
      this.frame.classList.add('is-fallback');
      this.videoEl.hidden = true;
      this.playFallbackBtn.hidden = true;
      this.fallbackTitle.textContent = CONFIG.finalVideo.label || 'Final Memory';
      this.fallbackSub.textContent = 'Serve over HTTP/HTTPS (GitHub Pages, Vercel, or localhost) to unlock encrypted video.';
      this.fallbackEl.hidden = false;
      this.frame.classList.add('is-revealed');
    }

    _startIdleTimer() {
      this._clearIdleTimer();
      this.timerRemaining = IDLE_MS;
      this.timerPaused = false;
      this._scheduleIdleTimer(IDLE_MS);
    }

    _scheduleIdleTimer(ms) {
      const clamped = Math.max(0, ms);
      this.timerDeadline = performance.now() + clamped;
      this.timerId = window.setTimeout(() => {
        this._clearIdleTimer();
        if (this.state === STATES.IMAGE_VISIBLE) {
          this._beginGalaxyReturn();
        }
      }, clamped);

      const updateCountdown = () => {
        if (this.state !== STATES.IMAGE_VISIBLE || this.timerPaused) return;
        const left = Math.max(0, this.timerDeadline - performance.now());
        const frac = left / IDLE_MS;
        if (this.countdownBar) {
          this.countdownBar.style.transform = `scaleX(${frac.toFixed(4)})`;
        }
        if (this.countdownText) {
          this.countdownText.textContent = `${Math.ceil(left / 1000)}s`;
        }
        if (left > 0) {
          this.countdownRaf = requestAnimationFrame(updateCountdown);
        }
      };
      this.countdownRaf = requestAnimationFrame(updateCountdown);
    }

    _pauseIdleTimer() {
      if (this.state !== STATES.IMAGE_VISIBLE || this.timerPaused) return;
      this.timerPaused = true;
      this.timerRemaining = Math.max(0, this.timerDeadline - performance.now());
      if (this.timerId) {
        clearTimeout(this.timerId);
        this.timerId = 0;
      }
      if (this.countdownRaf) {
        cancelAnimationFrame(this.countdownRaf);
        this.countdownRaf = 0;
      }
    }

    _resumeIdleTimer() {
      if (this.state !== STATES.IMAGE_VISIBLE || !this.timerPaused) return;
      this.timerPaused = false;
      this._scheduleIdleTimer(this.timerRemaining);
    }

    _clearIdleTimer() {
      if (this.timerId) {
        clearTimeout(this.timerId);
        this.timerId = 0;
      }
      if (this.countdownRaf) {
        cancelAnimationFrame(this.countdownRaf);
        this.countdownRaf = 0;
      }
      this.timerPaused = false;
      if (this.countdownBar) {
        this.countdownBar.style.transform = 'scaleX(1)';
      }
      if (this.countdownText) {
        this.countdownText.textContent = `${Math.ceil(IDLE_MS / 1000)}s`;
      }
    }

    _beginGalaxyReturn(opts) {
      const token = ++this.transitionToken;
      const notifyGarden = !!(opts && opts.afterFinalVideo && !this._finalVideoTransitionFired);
      this._clearIdleTimer();
      this._wasPlayingBeforeHide = false;
      this._setState(STATES.GALAXY_RETURN);
      this._announce('Returning to galaxy');

      if (this.videoEl) {
        this.videoEl.pause();
        this.videoEl.classList.remove('is-ready');
      }
      this.frame.classList.remove('is-revealed');
      this.imgEl.classList.remove('is-ready');

      this.decoder.startDissolve({
        img: this.activeImg,
        duration: CONFIG.dissolveDurationMs || 650,
        onComplete: () => {
          if (token !== this.transitionToken) return;
          this._resetImmediate();
          if (notifyGarden) {
            this._finalVideoTransitionFired = true;
            window.dispatchEvent(new CustomEvent('memory:finalVideoEnded'));
          } else if (this.startBtn && this.inSection) {
            this.startBtn.focus({ preventScroll: true });
          }
        }
      });
    }

    _resetImmediate() {
      this.transitionToken += 1;
      this._clearIdleTimer();
      this.decoder.cancel();
      this.activeImg = null;
      this.currentIndex = 0;
      this._wasPlayingBeforeHide = false;
      if (this.videoEl) {
        this.videoEl.pause();
        this.videoEl.hidden = true;
        this.videoEl.classList.remove('is-ready');
        if (this._videoHasSrc) {
          this.videoEl.removeAttribute('src');
          this.videoEl.load();
          this._videoHasSrc = false;
        }
      }
      this.videoLoadError = false;
      this.imgEl.hidden = true;
      this.imgEl.classList.remove('is-ready');
      this.imgEl.removeAttribute('src');
      this.fallbackEl.hidden = true;
      this.playFallbackBtn.hidden = true;
      this.frame.classList.remove('is-revealed');
      this.frame.classList.remove('is-fallback');
      this.frame.classList.remove('is-video');
      this.frame.style.width = '';
      this.frame.style.aspectRatio = '';
      this._setState(STATES.GALAXY_IDLE);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      window.__MEMORY_PORTAL__ = new MemoryPortalController();
    });
  } else {
    window.__MEMORY_PORTAL__ = new MemoryPortalController();
  }
})();
