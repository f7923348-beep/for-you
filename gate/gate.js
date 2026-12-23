(() => {
  'use strict';

  const countdownView = document.getElementById('countdown-view');
  const welcomeView = document.getElementById('welcome-view');
  const welcomeBadge = document.getElementById('welcome-badge');
  const welcomeTitle = document.getElementById('welcome-title');
  const welcomeSub = document.getElementById('welcome-sub');
  const welcomeBackBtn = document.getElementById('welcome-back-btn');

  const cdDays = document.getElementById('cd-days');
  const cdHours = document.getElementById('cd-hours');
  const cdMinutes = document.getElementById('cd-minutes');
  const cdSeconds = document.getElementById('cd-seconds');

  const tabNormal = document.getElementById('tab-normal');
  const tabOverride = document.getElementById('tab-override');
  const pwLabel = document.getElementById('password-label');
  const pwInput = document.getElementById('gate-password');
  const togglePwBtn = document.getElementById('toggle-pw');
  const authForm = document.getElementById('auth-form');
  const submitBtn = document.getElementById('auth-submit');
  const feedbackEl = document.getElementById('auth-feedback');

  let mode = 'normal'; // 'normal' | 'override'
  let serverOffsetMs = 0; // serverNowMs - Date.now()
  let targetBirthdayMs = 0;
  let eligible = false;
  let normalVerified = false;
  let welcomeShown = false;
  let welcomeTransitioning = false;
  let tickTimer = 0;
  let syncTimer = 0;
  let syncInFlight = false;

  const pad2 = (n) => String(Math.max(0, Math.floor(n))).padStart(2, '0');

  function setFeedback(text, kind) {
    feedbackEl.textContent = text || '';
    feedbackEl.classList.remove('is-error', 'is-ok');
    if (kind === 'error') feedbackEl.classList.add('is-error');
    if (kind === 'ok') feedbackEl.classList.add('is-ok');
  }

  function resetPasswordVisibility() {
    pwInput.type = 'password';
    togglePwBtn.textContent = 'Show';
    togglePwBtn.setAttribute('aria-label', 'Show password');
    togglePwBtn.setAttribute('aria-pressed', 'false');
  }

  function setMode(next) {
    mode = next === 'override' ? 'override' : 'normal';
    const isOv = mode === 'override';
    tabNormal.classList.toggle('is-active', !isOv);
    tabNormal.setAttribute('aria-selected', String(!isOv));
    tabOverride.classList.toggle('is-active', isOv);
    tabOverride.setAttribute('aria-selected', String(isOv));
    pwInput.placeholder = isOv ? 'Enter Break Down Clock passphrase' : 'Enter passphrase';
    pwLabel.textContent = isOv ? 'Enter clock override passphrase' : 'Enter normal entry passphrase';
    submitBtn.textContent = isOv ? 'Unlock Early Access' : 'Enter';
    resetPasswordVisibility();
    setFeedback('', '');
  }

  tabNormal.addEventListener('click', () => setMode('normal'));
  tabOverride.addEventListener('click', () => setMode('override'));

  togglePwBtn.addEventListener('click', () => {
    const showing = pwInput.type === 'text';
    pwInput.type = showing ? 'password' : 'text';
    togglePwBtn.textContent = showing ? 'Show' : 'Hide';
    togglePwBtn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    togglePwBtn.setAttribute('aria-pressed', String(!showing));
    pwInput.focus();
  });

  function showWelcome(isEarlyAccess) {
    if (welcomeShown || welcomeTransitioning) return;
    welcomeTransitioning = true;
    countdownView.classList.remove('is-active');
    setTimeout(() => {
      welcomeTransitioning = false;
      welcomeShown = true;
      countdownView.hidden = true;
      welcomeBadge.hidden = !isEarlyAccess;
      if (isEarlyAccess) {
        welcomeTitle.textContent = 'Early Access Ready';
        welcomeSub.textContent = 'Break Down Clock verified. This temporary access resets on refresh.';
        welcomeBackBtn.hidden = false;
      } else {
        welcomeTitle.textContent = 'It’s Your Day, Ayesha!';
        welcomeSub.textContent = 'Today, the universe is celebrating you.';
        welcomeBackBtn.hidden = true;
      }
      welcomeView.hidden = false;
      requestAnimationFrame(() => welcomeView.classList.add('is-active'));
    }, 320);
  }

  welcomeBackBtn.addEventListener('click', async () => {
    try { await fetch('/api/logout', { method: 'POST' }); } catch (_) {}
    welcomeShown = false;
    welcomeTransitioning = false;
    welcomeView.classList.remove('is-active');
    welcomeView.hidden = true;
    countdownView.hidden = false;
    requestAnimationFrame(() => countdownView.classList.add('is-active'));
    pwInput.value = '';
    resetPasswordVisibility();
    setFeedback('', '');
    syncStatus();
  });

  function updateCountdownDisplay() {
    if (!targetBirthdayMs) return;
    const syncedNow = Date.now() + serverOffsetMs;
    const left = Math.max(0, targetBirthdayMs - syncedNow);

    const totalSec = Math.floor(left / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const minutes = Math.floor((totalSec % 3600) / 60);
    const seconds = totalSec % 60;

    cdDays.textContent = String(days).padStart(2, '0');
    cdHours.textContent = pad2(hours);
    cdMinutes.textContent = pad2(minutes);
    cdSeconds.textContent = pad2(seconds);

    if (left <= 0 && !syncInFlight) {
      // Authoritative server check right at midnight — never rely solely on client timer!
      syncStatus();
    }
  }

  async function syncStatus() {
    if (syncInFlight) return;
    syncInFlight = true;
    try {
      const res = await fetch('/api/status', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      serverOffsetMs = data.serverNowMs - Date.now();
      eligible = !!data.eligible;
      targetBirthdayMs = data.nextBirthdayMs || 0;

      if (eligible) {
        cdDays.textContent = '00';
        cdHours.textContent = '00';
        cdMinutes.textContent = '00';
        cdSeconds.textContent = '00';
        if (data.authorized) {
          showWelcome(false);
        } else if (normalVerified) {
          showWelcome(false);
        } else {
          setFeedback('It’s January 17! Enter the normal passphrase to step inside.', 'ok');
        }
      } else {
        updateCountdownDisplay();
      }
    } catch (_) {
      setFeedback('Unable to reach server clock. Please refresh.', 'error');
    } finally {
      syncInFlight = false;
    }
  }

  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = pwInput.value;
    if (!password) {
      setFeedback('Please enter the passphrase.', 'error');
      pwInput.focus();
      return;
    }

    submitBtn.disabled = true;
    setFeedback('Verifying…', '');

    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, password })
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok) {
        setFeedback(data.error || 'That passphrase doesn’t seem right. Please try again.', 'error');
        return;
      }

      serverOffsetMs = data.serverNowMs - Date.now();
      eligible = !!data.eligible;
      targetBirthdayMs = data.nextBirthdayMs || targetBirthdayMs;
      pwInput.value = '';
      resetPasswordVisibility();

      if (data.mode === 'override' && data.authorized) {
        showWelcome(true);
      } else if (data.mode === 'normal') {
        normalVerified = true;
        if (data.eligible && data.authorized) {
          showWelcome(false);
        } else {
          setFeedback('Passphrase verified. The garden unlocks automatically on January 17 at 00:00 IST.', 'ok');
          updateCountdownDisplay();
        }
      }
    } catch (_) {
      setFeedback('Connection interrupted. Please try again.', 'error');
    } finally {
      submitBtn.disabled = false;
    }
  });

  // Initialize and keep synced with authoritative server clock
  syncStatus();
  tickTimer = setInterval(updateCountdownDisplay, 1000);
  syncTimer = setInterval(() => {
    if (!document.hidden) syncStatus();
  }, 30000);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) syncStatus();
  });

  window.addEventListener('pageshow', (e) => {
    if (e.persisted) syncStatus();
  });

  // Expose nothing sensitive — clean lifecycle cleanup
  window.addEventListener('pagehide', () => {
    if (tickTimer) { clearInterval(tickTimer); tickTimer = 0; }
    if (syncTimer) { clearInterval(syncTimer); syncTimer = 0; }
  });
})();
