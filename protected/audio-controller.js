(() => {
  'use strict';

  const audio = document.getElementById('bday-music');
  const videoEl = document.getElementById('mp-video');
  const isEarlyAccess = document.body.dataset.earlyAccess === 'true';
  const STATE_KEY = 'bday_music_state';

  // Scoped minimal styles for floating music control & optional Early Access pill
  const style = document.createElement('style');
  style.textContent = `
    .bu-hud {
      position: fixed;
      top: calc(16px + env(safe-area-inset-top));
      left: calc(16px + env(safe-area-inset-left));
      z-index: 40;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 6px;
      pointer-events: none;
      font-family: 'DM Mono', ui-monospace, monospace;
    }
    .bu-audio-btn {
      pointer-events: auto;
      appearance: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 34px;
      padding: 6px 13px;
      border-radius: 999px;
      border: 1px solid rgba(255, 211, 106, 0.36);
      background: rgba(12, 14, 24, 0.72);
      color: #F5F0E1;
      font: inherit;
      font-size: 11px;
      letter-spacing: 0.04em;
      cursor: pointer;
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      touch-action: manipulation;
      transition: border-color 0.2s ease, background-color 0.2s ease, color 0.2s ease;
    }
    .bu-audio-btn:hover,
    .bu-audio-btn:focus-visible {
      border-color: #FFD36A;
      background: rgba(255, 176, 0, 0.16);
      color: #FFFFFF;
      outline: none;
    }
    .bu-audio-btn.is-needs-tap {
      border-color: rgba(255, 176, 0, 0.65);
      color: #FFD36A;
    }
    .bu-early-pill {
      pointer-events: none;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      min-height: 28px;
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid rgba(255, 176, 0, 0.32);
      background: rgba(12, 14, 24, 0.62);
      color: rgba(255, 211, 106, 0.9);
      font-size: 10px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }
    .bu-early-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #FFB000;
    }
    @media (max-width: 720px) {
      .bu-hud {
        top: calc(8px + env(safe-area-inset-top));
        left: calc(10px + env(safe-area-inset-left));
        flex-direction: row;
        align-items: center;
        gap: 6px;
      }
      .bu-audio-btn {
        min-height: 28px;
        padding: 4px 10px;
        font-size: 10px;
      }
      .bu-early-pill {
        min-height: 24px;
        padding: 3px 8px;
        font-size: 9px;
      }
      .bu-early-extra {
        display: none;
      }
    }
  `;
  document.head.appendChild(style);

  const hud = document.createElement('div');
  hud.className = 'bu-hud';

  let audioBtn = null;
  let userMuted = false;
  let pausedForVideo = false;
  let autoplayBlocked = false;
  let unlockBound = false;

  if (audio) {
    audio.volume = 0.55;
    try {
      const saved = JSON.parse(sessionStorage.getItem(STATE_KEY) || 'null');
      sessionStorage.removeItem(STATE_KEY);
      if (saved && typeof saved === 'object') {
        if (saved.muted === true) {
          userMuted = true;
          audio.muted = true;
        }
        if (typeof saved.time === 'number' && saved.time > 0) {
          const applyTime = () => {
            try {
              if (isFinite(audio.duration) && saved.time < audio.duration) {
                audio.currentTime = saved.time;
              }
            } catch (_) {}
          };
          if (audio.readyState >= 1) applyTime();
          else audio.addEventListener('loadedmetadata', applyTime, { once: true });
        }
      }
    } catch (_) {}
    audioBtn = document.createElement('button');
    audioBtn.type = 'button';
    audioBtn.id = 'bday-music-toggle';
    audioBtn.className = 'bu-audio-btn';
    hud.appendChild(audioBtn);
  }

  if (isEarlyAccess) {
    const pill = document.createElement('span');
    pill.id = 'early-access-badge';
    pill.className = 'bu-early-pill';
    pill.setAttribute('role', 'status');
    pill.setAttribute('aria-label', 'Early access temporary session — resets on refresh');
    pill.title = 'Temporary early access — resets on refresh';
    pill.innerHTML = '<span class="bu-early-dot" aria-hidden="true"></span><span>Early Access</span>';
    hud.appendChild(pill);
  }

  if (hud.childNodes.length > 0) {
    document.body.appendChild(hud);
  }

  function updateBtn() {
    if (!audioBtn || !audio) return;
    if (autoplayBlocked && audio.paused) {
      audioBtn.textContent = '♪ Tap to hear the music.';
      audioBtn.classList.add('is-needs-tap');
      audioBtn.setAttribute('aria-label', 'Play birthday music');
      audioBtn.setAttribute('aria-pressed', 'false');
    } else if (userMuted || audio.muted) {
      audioBtn.textContent = '♪ Muted';
      audioBtn.classList.remove('is-needs-tap');
      audioBtn.setAttribute('aria-label', 'Unmute birthday music');
      audioBtn.setAttribute('aria-pressed', 'false');
    } else if (pausedForVideo) {
      audioBtn.textContent = '♪ Paused';
      audioBtn.classList.remove('is-needs-tap');
      audioBtn.setAttribute('aria-label', 'Birthday music paused for video');
      audioBtn.setAttribute('aria-pressed', 'true');
    } else {
      audioBtn.textContent = '♪ On';
      audioBtn.classList.remove('is-needs-tap');
      audioBtn.setAttribute('aria-label', 'Mute birthday music');
      audioBtn.setAttribute('aria-pressed', 'true');
    }
  }

  function unbindUnlock() {
    if (!unlockBound) return;
    unlockBound = false;
    window.removeEventListener('pointerdown', onFirstGesture, true);
    window.removeEventListener('keydown', onFirstGesture, true);
  }

  function onFirstGesture(e) {
    if (e && e.target === audioBtn) return;
    if (userMuted || pausedForVideo) {
      unbindUnlock();
      return;
    }
    tryStartAudio(true);
  }

  function bindUnlock() {
    if (unlockBound || userMuted || pausedForVideo) return;
    unlockBound = true;
    window.addEventListener('pointerdown', onFirstGesture, true);
    window.addEventListener('keydown', onFirstGesture, true);
  }

  async function tryStartAudio(fromGesture) {
    if (!audio || userMuted || pausedForVideo) return;
    try {
      audio.muted = false;
      await audio.play();
      autoplayBlocked = false;
      unbindUnlock();
    } catch (_) {
      autoplayBlocked = true;
      if (!fromGesture) bindUnlock();
    }
    updateBtn();
  }

  if (audioBtn && audio) {
    audioBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (autoplayBlocked || audio.paused) {
        userMuted = false;
        pausedForVideo = false;
        autoplayBlocked = false;
        audio.muted = false;
        try {
          await audio.play();
          unbindUnlock();
        } catch (_) {
          autoplayBlocked = true;
          bindUnlock();
        }
      } else {
        userMuted = !userMuted;
        audio.muted = userMuted;
        if (userMuted) unbindUnlock();
      }
      updateBtn();
    });

    // Clean handover when final memory video plays / ends
    if (videoEl) {
      videoEl.addEventListener('play', () => {
        if (!audio.paused) {
          pausedForVideo = true;
          audio.pause();
          updateBtn();
        }
      });
      const resumeAfterVideo = () => {
        if (!pausedForVideo) return;
        pausedForVideo = false;
        if (!userMuted && !document.hidden) {
          tryStartAudio();
        } else {
          updateBtn();
        }
      };
      videoEl.addEventListener('ended', resumeAfterVideo);
      videoEl.addEventListener('pause', () => {
        // Wait briefly to avoid fluttering during seeking or end events
        setTimeout(() => {
          if (videoEl.paused || videoEl.hidden) resumeAfterVideo();
        }, 120);
      });
    }

    // Attempt once on load; show tasteful fallback if browser blocks audible autoplay
    updateBtn();
    tryStartAudio(false);
  }
})();
