// ============================================================================
// Mobile Landscape Gate ("Rotate Your Mobile" Enforcer + Auto-Pause/Resume)
// Blocks startup on portrait mobile/touch viewports (< 1024px) until rotated
// to landscape, pauses animations if rotated back to portrait, and calls
// resize/resume hooks cleanly.
// ============================================================================

let injectedStyles = false;

function injectGateStyles() {
  if (injectedStyles || typeof document === 'undefined') return;
  injectedStyles = true;
  const style = document.createElement('style');
  style.id = 'landscape-gate-styles';
  style.textContent = `
    #landscape-rotate-gate {
      position: fixed;
      inset: 0;
      z-index: 99999;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px;
      text-align: center;
      background: radial-gradient(circle at 50% 42%, rgba(17, 24, 39, 0.94) 0%, rgba(4, 6, 12, 0.97) 75%);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      color: #f8fafc;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.35s ease;
    }
    #landscape-rotate-gate.active {
      opacity: 1;
      pointer-events: auto;
    }
    .lrg-card {
      max-width: 340px;
      padding: 28px 26px;
      border-radius: 24px;
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid rgba(255, 190, 46, 0.34);
      box-shadow: 0 22px 54px rgba(0, 0, 0, 0.65), 0 0 32px rgba(255, 190, 46, 0.14);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 14px;
    }
    .lrg-phone-wrap {
      width: 68px;
      height: 68px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 18px;
      background: rgba(255, 190, 46, 0.12);
      border: 1px solid rgba(255, 190, 46, 0.28);
    }
    .lrg-phone-svg {
      width: 38px;
      height: 38px;
      color: #ffbe2e;
      animation: lrgRotatePhone 2.2s ease-in-out infinite;
      transform-origin: center center;
    }
    @keyframes lrgRotatePhone {
      0%, 18% { transform: rotate(0deg); }
      48%, 74% { transform: rotate(-90deg); }
      92%, 100% { transform: rotate(0deg); }
    }
    .lrg-title {
      margin: 0;
      font-size: 20px;
      font-weight: 600;
      letter-spacing: -0.01em;
      color: #fffbeb;
    }
    .lrg-sub {
      margin: 0;
      font-size: 13.5px;
      line-height: 1.48;
      color: rgba(226, 232, 240, 0.8);
    }
  `;
  document.head.appendChild(style);
}

export function isPortraitBlocked() {
  if (typeof window === 'undefined') return false;
  const w = window.innerWidth || document.documentElement?.clientWidth || 1024;
  const h = window.innerHeight || document.documentElement?.clientHeight || 768;
  const isTouch = ('ontouchstart' in window) || ((navigator?.maxTouchPoints || 0) > 0);
  const isPortrait = h > w;
  return isPortrait && (isTouch || w < 1024);
}

/**
 * Enforces landscape orientation on portrait mobile/touch viewports.
 * Defers onStart until landscape, pauses via onPause on portrait rotation,
 * and resumes + calls onResize when returned to landscape.
 */
export function createLandscapeGate({ onStart, onPause, onResume, onResize } = {}) {
  if (typeof document === 'undefined' || !document.body) {
    return {
      isBlocked: () => false,
      destroy() {}
    };
  }

  injectGateStyles();

  let overlay = document.getElementById('landscape-rotate-gate');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'landscape-rotate-gate';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Rotate Your Mobile');
    overlay.innerHTML = `
      <div class="lrg-card">
        <div class="lrg-phone-wrap">
          <svg class="lrg-phone-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="7" y="2" width="10" height="20" rx="2.2" />
            <line x1="11" y1="18.5" x2="13" y2="18.5" />
          </svg>
        </div>
        <h2 class="lrg-title">Rotate Your Mobile</h2>
        <p class="lrg-sub">Please turn your phone to landscape mode to begin</p>
      </div>
    `;
    document.body.appendChild(overlay);
  }

  let started = false;
  let blocked = isPortraitBlocked();
  let lockTried = false;

  const tryLockLandscape = () => {
    if (lockTried || isPortraitBlocked()) return;
    lockTried = true;
    try {
      if (screen?.orientation?.lock) {
        screen.orientation.lock('landscape').catch(() => {});
      }
    } catch {
      // Ignored on browsers that disallow orientation lock outside fullscreen
    }
  };

  window.addEventListener('pointerdown', tryLockLandscape, { once: true, passive: true });

  const syncGateState = (fromInit = false) => {
    const nowBlocked = isPortraitBlocked();
    if (nowBlocked) {
      overlay.classList.add('active');
      if (!blocked && started) {
        blocked = true;
        onPause?.();
      } else {
        blocked = true;
      }
      return;
    }

    overlay.classList.remove('active');
    const wasBlocked = blocked;
    blocked = false;
    onResize?.();

    if (!started) {
      started = true;
      requestAnimationFrame(() => {
        onResize?.();
        onStart?.();
      });
    } else if (wasBlocked && !fromInit) {
      onResume?.();
    }
  };

  const handleViewportChange = () => {
    syncGateState(false);
    setTimeout(() => syncGateState(false), 120);
  };

  window.addEventListener('resize', handleViewportChange);
  window.addEventListener('orientationchange', handleViewportChange);
  if (screen?.orientation?.addEventListener) {
    screen.orientation.addEventListener('change', handleViewportChange);
  }

  syncGateState(true);

  return {
    isBlocked: () => blocked,
    destroy() {
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('orientationchange', handleViewportChange);
      if (screen?.orientation?.removeEventListener) {
        screen.orientation.removeEventListener('change', handleViewportChange);
      }
    }
  };
}
