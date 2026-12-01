/**
 * 365-Moon Observatory — Pure Space Void (#020308) Behind VAREN & the Girl
 * Features:
 * - Uses 128x128 WebP Texture Atlas (moon/atlas.webp) during 5 moons/sec auto-play
 *   with smooth batched fallback cache and lazy full-res fetch for Day 365 (2026-12-03.jpg)
 * - Auto-runs Orbital Dial continuously at 5 moons/sec (Day 1 -> Dec 3, 2026)
 * - Every passed moon launches an arcing mini-moon spark from the dial rim into a
 *   permanent twinkling background star (365 stars by Day 365)
 * - Decelerates cleanly onto Dec 3, 2026 with silver-gold halo + "December 3, 2026 · 365 Nights Complete"
 * - Supports muted-by-default Web Audio mechanical aperture ticks & subtle space hum
 */

export function createMoonObservatory({
  rootEl,
  uiLayerEl,
  onMoonLightChange = () => {},
  onDialComplete = () => {},
  onExitToSkyFly = () => {}
}) {
  if (!rootEl || !uiLayerEl) {
    return {
      preload: () => Promise.resolve(),
      start: () => {},
      stop: () => {},
      resize: () => {},
      setVisible: () => {},
      destroy: () => {}
    };
  }

  rootEl.innerHTML = `
    <canvas id="moon-canvas" aria-label="365-Moon Orbital Dial Observatory"></canvas>
    <div id="moon-grain" aria-hidden="true"></div>
  `;

  uiLayerEl.innerHTML = `
    <!-- Clean Minimalist Top Header & Muted Audio Toggle (Tabs hidden during auto-play cinema) -->
    <div id="moon-hud-top" class="moon-hud-top hidden">
      <div class="moon-auto-badge">ORBITING 365 NIGHTS</div>
      <button id="moon-sound-btn" type="button" class="moon-icon-btn" title="Toggle Cosmic Sound" aria-label="Toggle Cosmic Sound">🔇</button>
    </div>

    <!-- Centered Orbital Dial Date & Phase Caption -->
    <div id="moon-dial-hud" class="moon-dial-hud hidden">
      <div id="moon-dial-date" class="moon-dial-date">December 3, 2025</div>
      <div id="moon-dial-meta" class="moon-dial-meta">NIGHT 001 / 365 · FULL MOON · 99.9%</div>
    </div>
  `;

  const canvas = rootEl.querySelector('#moon-canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const hudTopEl = uiLayerEl.querySelector('#moon-hud-top');
  const badgeEl = uiLayerEl.querySelector('.moon-auto-badge');
  const dialHudEl = uiLayerEl.querySelector('#moon-dial-hud');
  const dialDateEl = uiLayerEl.querySelector('#moon-dial-date');
  const dialMetaEl = uiLayerEl.querySelector('#moon-dial-meta');
  const soundBtnEl = uiLayerEl.querySelector('#moon-sound-btn');

  // Offscreen soft circular sprite for tiny twinkling stars
  const starGlowCanvas = document.createElement('canvas');
  starGlowCanvas.width = starGlowCanvas.height = 32;
  {
    const sCtx = starGlowCanvas.getContext('2d');
    const g = sCtx.createRadialGradient(16, 16, 0.5, 16, 16, 16);
    g.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    g.addColorStop(0.28, 'rgba(226, 238, 255, 0.85)');
    g.addColorStop(0.65, 'rgba(180, 206, 255, 0.22)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sCtx.fillStyle = g;
    sCtx.fillRect(0, 0, 32, 32);
  }

  const state = {
    active: false,
    visible: false,
    loaded: false,
    loadingPromise: null,
    manifest: null,
    entries: [],
    atlasImg: null,
    fallbackThumbs: new Map(),
    fullResCache: new Map(),
    dialFloatIndex: 0.0,
    activeIndex: 0,
    lastSpawnedDay: -1,
    completed: false,
    autoPlaying: true,
    userScrubbing: false,
    dragLastAngle: 0,
    stars: [],          // Fixed 365 target star positions across #020308 sky
    flyingSparks: [],   // Active arcing mini-moon particles leaving the dial rim
    settledStars: [],   // Stars already lit by passed moons
    vw: window.innerWidth,
    vh: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.25 : 1.5),
    rafId: 0,
    lastTs: 0,
    soundEnabled: false
  };

  // =========================================================================
  // Muted-by-Default Web Audio Engine (Subtle Aperture Ticks + Deep Space Hum)
  // =========================================================================
  let audioCtx = null;
  let humOscA = null;
  let humOscB = null;
  let humGain = null;

  function ensureAudio() {
    if (audioCtx) return true;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    audioCtx = new AudioCtor();
    humOscA = audioCtx.createOscillator();
    humOscB = audioCtx.createOscillator();
    const filter = audioCtx.createBiquadFilter();
    humGain = audioCtx.createGain();
    humOscA.type = 'sine';
    humOscB.type = 'triangle';
    humOscA.frequency.value = 55;
    humOscB.frequency.value = 82.5;
    filter.type = 'lowpass';
    filter.frequency.value = 175;
    humGain.gain.value = 0.0;
    humOscA.connect(filter);
    humOscB.connect(filter);
    filter.connect(humGain);
    humGain.connect(audioCtx.destination);
    humOscA.start();
    humOscB.start();
    return true;
  }

  function updateAudioLandscape(illumNorm) {
    if (!audioCtx || !humGain) return;
    const now = audioCtx.currentTime;
    const gainVal = state.soundEnabled && state.active ? (0.012 + illumNorm * 0.015) : 0.0;
    humGain.gain.setTargetAtTime(gainVal, now, 0.14);
  }

  function playApertureTick(accent = false) {
    if (!state.soundEnabled || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 1080 : 780, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.02);
    g.gain.setValueAtTime(accent ? 0.03 : 0.016, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.024);
  }

  soundBtnEl.addEventListener('click', async () => {
    if (!ensureAudio()) return;
    if (audioCtx.state === 'suspended') {
      try { await audioCtx.resume(); } catch (_) {}
    }
    state.soundEnabled = !state.soundEnabled;
    soundBtnEl.textContent = state.soundEnabled ? '🔊' : '🔇';
    soundBtnEl.classList.toggle('active', state.soundEnabled);
    const e = state.entries[state.activeIndex];
    updateAudioLandscape(e ? e.illumination / 100 : 0.5);
    if (state.soundEnabled) playApertureTick(true);
  });

  // =========================================================================
  // Deterministic 365 Star Coordinates (Distributed in Space Around the Dial)
  // =========================================================================
  function hashFloat(seed) {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function buildStarTargets() {
    state.stars = [];
    for (let i = 0; i < 365; i++) {
      // Keep stars clear of bottom character corners while spreading organically through pure space
      let u = hashFloat(i * 3.17 + 1.0);
      let v = 0.06 + hashFloat(i * 5.41 + 2.0) * 0.80;
      // Gently push away from exact center dial disc so stars frame it cleanly
      const dx = u - 0.5;
      const dy = v - 0.42;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.16 && dist > 0.0001) {
        const push = 0.17 / dist;
        u = Math.max(0.03, Math.min(0.97, 0.5 + dx * push));
        v = Math.max(0.05, Math.min(0.88, 0.42 + dy * push));
      }
      state.stars.push({
        idx: i,
        u,
        v,
        radius: 1.2 + hashFloat(i * 7.13 + 3.0) * 1.9,
        twinklePhase: hashFloat(i * 11.7 + 4.0) * Math.PI * 2,
        twinkleSpeed: 1.2 + hashFloat(i * 9.3 + 5.0) * 2.2,
        warmTint: hashFloat(i * 4.7 + 6.0) > 0.78
      });
    }
  }

  // =========================================================================
  // Manifest, 128x128 Atlas + Lazy Dec 3, 2026 Full-Res Loader
  // =========================================================================
  function startBatchedThumbFallback() {
    let cursor = 0;
    function processBatch() {
      if (!state.entries.length || cursor >= state.entries.length) return;
      const batchEnd = Math.min(cursor + 8, state.entries.length);
      for (let k = cursor; k < batchEnd; k++) {
        const entry = state.entries[k];
        if (state.fallbackThumbs.has(entry.i)) continue;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = 128;
          c.height = 128;
          c.getContext('2d').drawImage(img, 0, 0, 128, 128);
          state.fallbackThumbs.set(entry.i, c);
        };
        img.src = entry.file;
      }
      cursor = batchEnd;
      if (cursor < state.entries.length) {
        setTimeout(() => requestAnimationFrame(processBatch), 20);
      }
    }
    requestAnimationFrame(processBatch);
  }

  function lazyFetchFullRes(entry) {
    if (!entry) return Promise.resolve(null);
    const cached = state.fullResCache.get(entry.i);
    if (cached && cached.complete && cached.naturalWidth > 0) return Promise.resolve(cached);
    if (cached && cached._promise) return cached._promise;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    const promise = new Promise((resolve) => {
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
    });
    img._promise = promise;
    state.fullResCache.set(entry.i, img);
    img.src = entry.file;
    return promise;
  }

  function preload() {
    if (state.loaded) return Promise.resolve();
    if (state.loadingPromise) return state.loadingPromise;

    state.loadingPromise = (async () => {
      const resp = await fetch('moon/moon-manifest.json');
      if (!resp.ok) throw new Error(`Failed loading moon/moon-manifest.json (${resp.status})`);
      const manifest = await resp.json();
      state.manifest = manifest;
      state.entries = manifest.entries || [];
      buildStarTargets();

      await new Promise((resolve) => {
        const atlas = new Image();
        atlas.crossOrigin = 'anonymous';
        atlas.onload = () => {
          state.atlasImg = atlas;
          resolve();
        };
        atlas.onerror = () => {
          startBatchedThumbFallback();
          resolve();
        };
        atlas.src = manifest.atlas?.file || 'moon/atlas.webp';
      });

      // Warm-preload final December 3, 2026 full-res moon quietly in background
      if (state.entries.length) {
        lazyFetchFullRes(state.entries[state.entries.length - 1]);
      }

      state.loaded = true;
    })();

    return state.loadingPromise;
  }

  // =========================================================================
  // Passed-Moon Spark Spawner -> Arcs Outward into Deep Space Star
  // =========================================================================
  function spawnPassedMoonSpark(dayIdx, dialCx, dialCy, dialRadius) {
    if (dayIdx < 0 || dayIdx >= state.stars.length) return;
    if (state.settledStars.includes(dayIdx)) return;

    const star = state.stars[dayIdx];
    const ang = (dayIdx / 365) * Math.PI * 2 - Math.PI * 0.5;
    const sx = dialCx + Math.cos(ang) * dialRadius;
    const sy = dialCy + Math.sin(ang) * dialRadius;
    const tx = star.u * state.vw;
    const ty = star.v * state.vh;

    // Control point creates a graceful sweeping arc into deep space
    const midX = (sx + tx) * 0.5 + (Math.cos(ang + 1.1) * 56);
    const midY = (sy + ty) * 0.5 + (Math.sin(ang + 1.1) * 56);

    state.flyingSparks.push({
      dayIdx,
      entry: state.entries[dayIdx],
      sx,
      sy,
      midX,
      midY,
      tx,
      ty,
      age: 0,
      dur: 0.82
    });
  }

  function updateDialCaptions(idx) {
    const e = state.entries[idx];
    if (!e) return;

    if (state.completed && idx >= state.entries.length - 1) {
      dialDateEl.textContent = 'December 3, 2026 · 365 Nights Complete';
      dialMetaEl.textContent = `${e.phaseName.toUpperCase()} · ${e.illumination.toFixed(1)}% · ONE ORBIT FULFILLED ✨`;
      badgeEl.textContent = '365 NIGHTS COMPLETE';
      dialHudEl.classList.add('completed');
    } else {
      // Display Day 1 cleanly as December 3, 2025 -> December 3, 2026 arc
      const dateText = idx === 0 ? 'December 3, 2025' : `${e.displayDate}, ${e.year}`;
      dialDateEl.textContent = dateText;
      const anchorBit = e.anchor ? ` · ${e.anchor.label.toUpperCase()}` : '';
      dialMetaEl.textContent = `NIGHT ${String(idx + 1).padStart(3, '0')} / 365 · ${e.illumination.toFixed(0)}%${anchorBit}`;
      badgeEl.textContent = `NIGHT ${String(idx + 1).padStart(3, '0')} / 365`;
      dialHudEl.classList.remove('completed');
    }
  }

  function emitMoonLight(idx) {
    const e = state.entries[idx];
    if (!e) return;
    const illumNorm = Math.max(0.10, Math.min(1, e.illumination / 100));
    onMoonLightChange(illumNorm, Boolean(e.anchor), e);
    updateAudioLandscape(e.illumination / 100);
  }

  // =========================================================================
  // Canvas Drawing Helper (Screen Blending + Clean Circular Mask)
  // =========================================================================
  function drawMoonSprite(entry, cx, cy, drawSize, alpha, preferFullRes = false) {
    if (!entry || alpha <= 0.01 || drawSize <= 0.5) return;
    const half = drawSize * 0.5;
    const tileSize = state.manifest?.atlas?.tileSize || 128;
    const fullImg = preferFullRes ? state.fullResCache.get(entry.i) : null;
    const hasFull = fullImg && fullImg.complete && fullImg.naturalWidth > 0;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = 'screen';
    ctx.beginPath();
    ctx.arc(cx, cy, half * 0.98, 0, Math.PI * 2);
    ctx.clip();

    if (hasFull) {
      ctx.drawImage(fullImg, cx - half, cy - half, drawSize, drawSize);
    } else if (state.atlasImg) {
      ctx.drawImage(
        state.atlasImg,
        entry.atlasCol * tileSize,
        entry.atlasRow * tileSize,
        tileSize,
        tileSize,
        cx - half,
        cy - half,
        drawSize,
        drawSize
      );
    } else {
      const fb = state.fallbackThumbs.get(entry.i);
      if (fb) {
        ctx.drawImage(fb, cx - half, cy - half, drawSize, drawSize);
      } else {
        ctx.fillStyle = `rgba(234,232,227,${0.3 + (entry.illumination / 100) * 0.6})`;
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // =========================================================================
  // 60fps Space Orbital Dial + 365 Twinkling Star Transform Loop
  // =========================================================================
  function renderFrame(ts) {
    if (!state.active) return;
    state.rafId = requestAnimationFrame(renderFrame);

    const dt = state.lastTs ? Math.min(0.05, (ts - state.lastTs) / 1000) : 0.016;
    state.lastTs = ts;
    const elapsed = ts * 0.001;

    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#020308';
    ctx.fillRect(0, 0, state.vw, state.vh);

    if (!state.loaded || !state.entries.length) return;

    const vw = state.vw;
    const vh = state.vh;
    const dialCx = vw * 0.5;
    const dialCy = vh * 0.41;
    const dialRadius = Math.min(vw * 0.34, vh * 0.27, 215);
    const dialImgSize = Math.min(vw * 0.48, vh * 0.36, 278);

    // Advance Continuous Auto-Running Moon Cycle at Exact 20 Moons/Sec (with smooth Dec 3 landing)
    if (state.autoPlaying && !state.completed && !state.userScrubbing) {
      const maxIdx = state.entries.length - 1; // 364 (Dec 3, 2026)
      const remaining = maxIdx - state.dialFloatIndex;
      // 20.0 moons/sec through Day 356, then gentle smooth deceleration onto Day 365
      const speed = remaining > 8.0 ? 20.0 : Math.max(1.2, (remaining / 8.0) * 20.0);
      state.dialFloatIndex = Math.min(maxIdx, state.dialFloatIndex + dt * speed);

      const newIdx = Math.min(maxIdx, Math.floor(state.dialFloatIndex + 0.0001));
      if (newIdx > state.activeIndex) {
        for (let d = state.activeIndex; d < newIdx; d++) {
          spawnPassedMoonSpark(d, dialCx, dialCy, dialImgSize * 0.45);
        }
        state.activeIndex = newIdx;
        updateDialCaptions(newIdx);
        emitMoonLight(newIdx);
        playApertureTick(Boolean(state.entries[newIdx]?.anchor));
      }

      if (state.dialFloatIndex >= maxIdx - 0.001) {
        state.dialFloatIndex = maxIdx;
        state.activeIndex = maxIdx;
        if (!state.completed) {
          state.completed = true;
          spawnPassedMoonSpark(maxIdx, dialCx, dialCy, dialImgSize * 0.45);
          updateDialCaptions(maxIdx);
          emitMoonLight(maxIdx);
          playApertureTick(true);
          onDialComplete(state.entries[maxIdx]);
        }
      }
    }

    // 1. Render Permanent Settled Background Stars (One Twinkling Star for Each Passed Night)
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < state.settledStars.length; i++) {
      const s = state.stars[state.settledStars[i]];
      if (!s) continue;
      const sx = s.u * vw;
      const sy = s.v * vh;
      const twinkle = 0.48 + 0.52 * Math.sin(elapsed * s.twinkleSpeed + s.twinklePhase);
      const glowSz = s.radius * (3.6 + twinkle * 2.4);

      ctx.globalAlpha = 0.45 + twinkle * 0.52;
      ctx.drawImage(starGlowCanvas, sx - glowSz * 0.5, sy - glowSz * 0.5, glowSz, glowSz);

      ctx.globalAlpha = 0.78 + twinkle * 0.22;
      ctx.fillStyle = s.warmTint ? '#f5f7ff' : '#e6f0ff';
      ctx.beginPath();
      ctx.arc(sx, sy, s.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2. Render Arcing Passed-Moon Particles Transforming into Stars
    for (let i = state.flyingSparks.length - 1; i >= 0; i--) {
      const sp = state.flyingSparks[i];
      sp.age += dt;
      const u = Math.min(1, sp.age / sp.dur);
      const eu = 1 - Math.pow(1 - u, 2.4);
      const inv = 1 - eu;
      const px = inv * inv * sp.sx + 2 * inv * eu * sp.midX + eu * eu * sp.tx;
      const py = inv * inv * sp.sy + 2 * inv * eu * sp.midY + eu * eu * sp.ty;

      // Shrink from miniature moon thumbnail down into glowing star point
      const sparkSize = Math.max(2.5, (1.0 - eu) * 14.0 + 2.5);
      if (u < 0.65 && sp.entry) {
        drawMoonSprite(sp.entry, px, py, sparkSize, (1.0 - u * 0.8), false);
      }
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.92;
      const haloSz = sparkSize * 2.4;
      ctx.drawImage(starGlowCanvas, px - haloSz * 0.5, py - haloSz * 0.5, haloSz, haloSz);
      ctx.restore();

      if (u >= 1) {
        state.settledStars.push(sp.dayIdx);
        state.flyingSparks.splice(i, 1);
      }
    }

    // 3. Soft Center Halo Behind the Floating Moon (No Circular Ring or Ticks)
    const activeEntry = state.entries[state.activeIndex];
    const illumNorm = activeEntry ? activeEntry.illumination / 100 : 0.6;
    ctx.save();
    const haloRad = dialImgSize * (state.completed ? 1.18 : 0.95);
    const haloGrad = ctx.createRadialGradient(dialCx, dialCy, dialImgSize * 0.16, dialCx, dialCy, haloRad);
    if (state.completed) {
      haloGrad.addColorStop(0, 'rgba(255, 244, 214, 0.22)');
      haloGrad.addColorStop(0.55, 'rgba(212, 172, 118, 0.09)');
      haloGrad.addColorStop(1, 'rgba(2, 3, 8, 0)');
    } else {
      haloGrad.addColorStop(0, `rgba(220, 232, 255, ${0.04 + illumNorm * 0.10})`);
      haloGrad.addColorStop(0.65, `rgba(180, 200, 235, ${0.015 + illumNorm * 0.025})`);
      haloGrad.addColorStop(1, 'rgba(2, 3, 8, 0)');
    }
    ctx.fillStyle = haloGrad;
    ctx.fillRect(dialCx - haloRad, dialCy - haloRad, haloRad * 2, haloRad * 2);
    ctx.restore();

    // 4. Centered Real Moon Photo from moon/ (Libration + Size Pulse + Dec 3 Full-Res)
    if (activeEntry) {
      const mx = dialCx + (activeEntry.librationLon || 0) * 1.1;
      const my = dialCy + (activeEntry.librationLat || 0) * 1.1;
      const pulseScale = state.completed ? (1.0 + Math.sin(elapsed * 1.6) * 0.018) : 1.0;
      const drawSize = dialImgSize * (activeEntry.angularScale || 1.0) * pulseScale;
      drawMoonSprite(activeEntry, mx, my, drawSize, 1.0, state.completed);
    }
  }

  // =========================================================================
  // Gentle Scrubbing Support After/During Auto-Play
  // =========================================================================
  function getCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  canvas.addEventListener('pointerdown', (ev) => {
    if (!state.active || !state.loaded) return;
    const { x, y } = getCoords(ev);
    state.userScrubbing = true;
    state.dragLastAngle = Math.atan2(y - state.vh * 0.41, x - state.vw * 0.5);
    canvas.setPointerCapture?.(ev.pointerId);
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (!state.active || !state.loaded || !state.userScrubbing) return;
    const { x, y } = getCoords(ev);
    const ang = Math.atan2(y - state.vh * 0.41, x - state.vw * 0.5);
    let dAng = ang - state.dragLastAngle;
    if (dAng > Math.PI) dAng -= Math.PI * 2;
    if (dAng < -Math.PI) dAng += Math.PI * 2;
    state.dragLastAngle = ang;

    state.dialFloatIndex = Math.max(0, Math.min(364, state.dialFloatIndex + (dAng / (Math.PI * 2)) * 365));
    const idx = Math.round(state.dialFloatIndex);
    if (idx !== state.activeIndex) {
      state.activeIndex = idx;
      for (let d = 0; d <= idx; d++) {
        if (!state.settledStars.includes(d)) state.settledStars.push(d);
      }
      state.completed = idx >= 364;
      updateDialCaptions(idx);
      emitMoonLight(idx);
      playApertureTick(Boolean(state.entries[idx]?.anchor));
    }
  });

  const endScrub = () => { state.userScrubbing = false; };
  canvas.addEventListener('pointerup', endScrub);
  canvas.addEventListener('pointercancel', endScrub);

  // =========================================================================
  // Lifecycle API
  // =========================================================================
  function resize(w = window.innerWidth, h = window.innerHeight) {
    state.vw = w;
    state.vh = h;
    state.dpr = Math.min(window.devicePixelRatio || 1, w < 768 ? 1.25 : 1.5);
    canvas.width = Math.max(1, Math.floor(w * state.dpr));
    canvas.height = Math.max(1, Math.floor(h * state.dpr));
  }

  function setVisible(show) {
    state.visible = Boolean(show);
    rootEl.classList.toggle('active', state.visible);
    uiLayerEl.classList.toggle('active', state.visible);
  }

  async function start() {
    resize();
    setVisible(true);
    state.active = true;
    await preload();

    // Immediately start 20 moons/sec auto-play from Day 1
    state.dialFloatIndex = 0.0;
    state.activeIndex = 0;
    state.completed = false;
    state.autoPlaying = true;
    state.flyingSparks = [];
    state.settledStars = [];
    state.lastTs = 0;

    hudTopEl.classList.remove('hidden');
    dialHudEl.classList.remove('hidden');
    updateDialCaptions(0);
    emitMoonLight(0);

    if (!state.rafId) {
      state.rafId = requestAnimationFrame(renderFrame);
    }
  }

  function stop() {
    state.active = false;
    setVisible(false);
    hudTopEl.classList.add('hidden');
    dialHudEl.classList.add('hidden');
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
    updateAudioLandscape(0);
    if (audioCtx && audioCtx.state === 'running') {
      audioCtx.suspend().catch(() => {});
    }
  }

  resize();

  return {
    preload,
    start,
    stop,
    resize,
    setVisible,
    getFinalMoonFile: () => state.entries[state.entries.length - 1]?.file || 'moon/2026-12-03.jpg',
    getState: () => state,
    destroy: () => {
      stop();
      if (audioCtx) {
        audioCtx.close().catch(() => {});
        audioCtx = null;
      }
    }
  };
}
