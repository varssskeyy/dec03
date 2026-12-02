/**
 * Shared Persistent Audio Bridge, 125 BPM Beat Pulse & Seamless Iframe Navigation
 * Synchronizes all 5 stages to Coldplay - A Sky Full of Stars (audio/for.mp3, 125 BPM = 0.48s/beat)
 */

export const BEAT_BPM = 125;
export const BEAT_SEC = 60 / BEAT_BPM; // 0.48s per beat

let syncedMsgTime = null;
let syncedMsgPerfMs = 0;

if (typeof window !== 'undefined') {
  window.addEventListener('message', (event) => {
    const data = event && event.data;
    if (!data || data.type !== 'BGM_TIME') return;
    if (typeof data.time === 'number' && Number.isFinite(data.time)) {
      syncedMsgTime = data.time;
      syncedMsgPerfMs = performance.now();
    }
  });
}

/**
 * Reads continuous audio/for.mp3 playback position from parent master shell (index.html),
 * falling back cleanly to local stage elapsed time if opened standalone.
 */
export function getMusicTime(fallbackSec = 0) {
  try {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      const bgm = window.parent.document.getElementById('bgm');
      if (bgm && !bgm.paused && Number.isFinite(bgm.currentTime)) {
        return bgm.currentTime;
      }
    }
  } catch {
    // Cross-origin frame access ignored; use postMessage sync below
  }
  if (syncedMsgTime !== null) {
    return syncedMsgTime + Math.max(0, (performance.now() - syncedMsgPerfMs) * 0.001);
  }
  return fallbackSec;
}

/**
 * Gentle 125 BPM (480ms) cosine beat pulse (returns 0..1 peak on each kick beat).
 */
export function getBeatPulse(musicTimeSec = 0) {
  const phase = (Math.max(0, musicTimeSec) / BEAT_SEC) * Math.PI * 2;
  const raw = 0.5 + 0.5 * Math.cos(phase);
  return raw * raw;
}

/**
 * Transitions cleanly to the next scene through index.html's persistent fullscreen + audio shell,
 * or navigates directly via window.location.href if opened standalone.
 */
export function navigateNextScene(url) {
  if (typeof window === 'undefined') return;
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'NEXT_SCENE', url }, '*');
      return;
    }
  } catch {
    // Fallback below
  }
  window.location.href = url;
}

/**
 * Signals parent shell that the scene has painted its first frame so crossfade clears promptly.
 */
export function notifySceneReady() {
  if (typeof window === 'undefined') return;
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'SCENE_READY' }, '*');
    }
  } catch {
    // Ignore standalone
  }
}
