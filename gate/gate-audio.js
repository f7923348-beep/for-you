(() => {
  'use strict';

  const audio = document.getElementById('gate-music');
  const btn = document.getElementById('gate-music-toggle');
  const enterBtn = document.getElementById('enter-universe-btn');
  const STATE_KEY = 'bday_music_state';

  if (!audio || !btn) return;

  audio.volume = 0.55;

  let userMuted = false;
  let autoplayBlocked = false;
  let unlockBound = false;

  try {
    const saved = JSON.parse(sessionStorage.getItem(STATE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (saved.muted === true) userMuted = true;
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

  function saveState() {
    try {
      sessionStorage.setItem(STATE_KEY, JSON.stringify({
        time: audio.currentTime || 0,
        muted: userMuted
      }));
    } catch (_) {}
  }

  function updateBtn() {
    if (userMuted || audio.muted) {
      btn.textContent = '♪ Muted';
      btn.classList.remove('is-needs-tap');
      btn.setAttribute('aria-label', 'Unmute birthday music');
      btn.setAttribute('aria-pressed', 'false');
    } else if (autoplayBlocked && audio.paused) {
      btn.textContent = '♪ Tap to hear the music.';
      btn.classList.add('is-needs-tap');
      btn.setAttribute('aria-label', 'Play birthday music');
      btn.setAttribute('aria-pressed', 'false');
    } else {
      btn.textContent = '♪ On';
      btn.classList.remove('is-needs-tap');
      btn.setAttribute('aria-label', 'Mute birthday music');
      btn.setAttribute('aria-pressed', 'true');
    }
  }

  function unbindUnlock() {
    if (!unlockBound) return;
    unlockBound = false;
    window.removeEventListener('pointerdown', onFirstGesture, true);
    window.removeEventListener('keydown', onFirstGesture, true);
  }

  function onFirstGesture(e) {
    if (e && e.target === btn) return;
    if (userMuted) {
      unbindUnlock();
      return;
    }
    tryStartAudio(true);
  }

  function bindUnlock() {
    if (unlockBound || userMuted) return;
    unlockBound = true;
    window.addEventListener('pointerdown', onFirstGesture, true);
    window.addEventListener('keydown', onFirstGesture, true);
  }

  async function tryStartAudio(fromGesture) {
    if (userMuted) {
      updateBtn();
      return;
    }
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

  btn.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (autoplayBlocked || audio.paused) {
      userMuted = false;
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
    saveState();
    updateBtn();
  });

  if (enterBtn) {
    enterBtn.addEventListener('click', saveState);
  }
  window.addEventListener('pagehide', saveState);
  window.addEventListener('beforeunload', saveState);

  // Sync icon if playback pauses/starts externally
  audio.addEventListener('play', updateBtn);
  audio.addEventListener('pause', updateBtn);

  updateBtn();
  tryStartAudio(false);
})();
