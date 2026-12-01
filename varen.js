// Standalone VAREN 3D Character module (Three.js r128+ compatible)
// Extracted from varen.html without HTML HUDs, modals, audio, or global leaks.

const COLOR_THEMES = {
  solar: {
    name: 'Solar Gold',
    armor: '#fcfaf5',
    trim: '#f59e0b',
    glow: '#ffbe2e',
    blush: '#ff7b00',
    joint: '#181411'
  },
  cyan: {
    name: 'Celestial Cyan',
    armor: '#f8fafc',
    trim: '#0284c7',
    glow: '#00e5ff',
    blush: '#ff6ec7',
    joint: '#0f172a'
  },
  sakura: {
    name: 'Sakura Rose',
    armor: '#fff5f7',
    trim: '#ec4899',
    glow: '#ff4fd8',
    blush: '#ff2d55',
    joint: '#23121b'
  },
  emerald: {
    name: 'Emerald Gaia',
    armor: '#f4fbf7',
    trim: '#10b981',
    glow: '#34d399',
    blush: '#fbbf24',
    joint: '#0f221a'
  },
  violet: {
    name: 'Nebula Violet',
    armor: '#f5f3ff',
    trim: '#8b5cf6',
    glow: '#c084fc',
    blush: '#f472b6',
    joint: '#191326'
  },
  crimson: {
    name: 'Crimson Phoenix',
    armor: '#1c1917',
    trim: '#f59e0b',
    glow: '#ff453a',
    blush: '#ff9f0a',
    joint: '#0c0a09'
  },
  midnight: {
    name: 'Midnight Eclipse',
    armor: '#111827',
    trim: '#38bdf8',
    glow: '#00f2fe',
    blush: '#a855f7',
    joint: '#030712'
  }
};

export function createVaren(THREE, { lite = false } = {}) {
  if (!THREE) {
    throw new Error('createVaren(THREE) requires a Three.js instance.');
  }

  // ==========================================================================
  // 1. CHARACTER STATE
  // ==========================================================================
  const state = {
    action: 'wave',
    emotion: 'default',
    leftHandOverride: 'auto',   // 'auto' | 'open' | 'peace' | 'point' | 'thumb' | 'fist'
    rightHandOverride: 'auto',
    customEyeVar: null,         // null | 'arch' | 'oval' | 'angled' | 'chevron' | 'sleep' | 'star'
    customMouthVar: null,       // null | 'smile' | 'grin' | 'tongue' | 'diamond' | 'frown' | 'ring'
    speed: 1.0,
    eyeTracking: true,
    showHalo: true,
    showWings: true,
    rainbowMode: false,
    ultronMode: false,
    glowIntensity: null,
    activeThemeKey: 'solar',
    armorColor: '#fcfaf5',
    trimColor: '#f59e0b',
    ledBaseColor: '#ffbe2e',
    blushColor: '#ff7b00',
    jointColor: '#181411',
    mouseNDC: { x: 0, y: 0 },
    lookTarget: { x: 0, y: 0 },
    blinkTimer: 2.4,
    isBlinking: false,
    boopReaction: 0,
    jumpTriggerTime: -10
  };

  // ==========================================================================
  // 2. HIGH-DPI CURVED VISOR FACE, LOTUS EMBLEM & "VAREN" ENERGY WINGS
  // ==========================================================================
  const visorCanvas = document.createElement('canvas');
  visorCanvas.width = 1024;
  visorCanvas.height = 768;
  const vCtx = visorCanvas.getContext('2d');
  const visorTexture = new THREE.CanvasTexture(visorCanvas);
  visorTexture.anisotropy = 8;

  const emblemCanvas = document.createElement('canvas');
  emblemCanvas.width = 256;
  emblemCanvas.height = 256;
  const eCtx = emblemCanvas.getContext('2d');
  const emblemTexture = new THREE.CanvasTexture(emblemCanvas);

  const wingCanvasL = document.createElement('canvas');
  wingCanvasL.width = 512;
  wingCanvasL.height = 1024;
  const wCtxL = wingCanvasL.getContext('2d');
  const wingTexL = new THREE.CanvasTexture(wingCanvasL);

  const wingCanvasR = document.createElement('canvas');
  wingCanvasR.width = 512;
  wingCanvasR.height = 1024;
  const wCtxR = wingCanvasR.getContext('2d');
  const wingTexR = new THREE.CanvasTexture(wingCanvasR);

  function hexToRgba(hex, alpha) {
    const c = new THREE.Color(hex);
    return `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, ${alpha})`;
  }

  function fillRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
    ctx.fill();
  }

  function drawVarenLeafLogo(ctx, cx, cy, scale, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;

    ctx.beginPath();
    ctx.moveTo(0, -42);
    ctx.quadraticCurveTo(22, -12, 0, 26);
    ctx.quadraticCurveTo(-22, -12, 0, -42);
    ctx.fill();

    ctx.save();
    ctx.rotate(-0.52);
    ctx.beginPath();
    ctx.moveTo(-6, -28);
    ctx.quadraticCurveTo(12, -5, -4, 24);
    ctx.quadraticCurveTo(-22, -2, -6, -28);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.rotate(0.52);
    ctx.beginPath();
    ctx.moveTo(6, -28);
    ctx.quadraticCurveTo(22, -2, 4, 24);
    ctx.quadraticCurveTo(-12, -5, 6, -28);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawFourPointSparkle(ctx, cx, cy, radius, color, fillInside = false) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.quadraticCurveTo(0, 0, radius, 0);
    ctx.quadraticCurveTo(0, 0, 0, radius);
    ctx.quadraticCurveTo(0, 0, -radius, 0);
    ctx.quadraticCurveTo(0, 0, 0, -radius);
    ctx.closePath();
    if (fillInside) ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function updateEmblemAndWingTextures(glowHex, trimHex) {
    eCtx.clearRect(0, 0, 256, 256);
    eCtx.fillStyle = '#120e0b';
    eCtx.beginPath();
    eCtx.arc(128, 128, 122, 0, Math.PI * 2);
    eCtx.fill();

    eCtx.strokeStyle = glowHex;
    eCtx.shadowColor = glowHex;
    eCtx.shadowBlur = 16;
    eCtx.lineWidth = 10;
    eCtx.beginPath();
    eCtx.arc(128, 128, 108, 0, Math.PI * 2);
    eCtx.stroke();

    drawVarenLeafLogo(eCtx, 128, 136, 1.55, glowHex);
    emblemTexture.needsUpdate = true;

    [
      { ctx: wCtxL, isRight: false, tex: wingTexL },
      { ctx: wCtxR, isRight: true, tex: wingTexR }
    ].forEach(({ ctx, isRight, tex }) => {
      const w = 512;
      const h = 1024;
      ctx.clearRect(0, 0, w, h);

      ctx.save();
      if (isRight) {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }

      ctx.beginPath();
      ctx.moveTo(465, 35);
      ctx.bezierCurveTo(325, 110, 105, 330, 42, 650);
      ctx.bezierCurveTo(18, 785, 38, 910, 68, 990);
      ctx.bezierCurveTo(130, 865, 238, 765, 350, 640);
      ctx.bezierCurveTo(430, 540, 472, 295, 465, 35);
      ctx.closePath();

      const grad = ctx.createLinearGradient(465, 35, 55, 975);
      grad.addColorStop(0, hexToRgba(glowHex, 0.72));
      grad.addColorStop(0.45, hexToRgba(glowHex, 0.34));
      grad.addColorStop(0.85, hexToRgba(trimHex, 0.46));
      grad.addColorStop(1, hexToRgba(glowHex, 0.88));
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = glowHex;
      ctx.shadowColor = glowHex;
      ctx.shadowBlur = 24;
      ctx.lineWidth = 14;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(442, 85);
      ctx.bezierCurveTo(335, 315, 248, 555, 68, 965);
      ctx.strokeStyle = hexToRgba('#ffffff', 0.65);
      ctx.lineWidth = 6;
      ctx.stroke();

      drawFourPointSparkle(ctx, 245, 555, 34, glowHex, false);
      drawFourPointSparkle(ctx, 142, 760, 27, glowHex, false);

      ctx.restore();

      if (isRight) {
        ctx.save();
        ctx.translate(278, 595);
        ctx.rotate(0.11);
        drawVarenLeafLogo(ctx, 0, -35, 0.64, glowHex);
        ctx.font = '700 38px Orbitron, sans-serif';
        ctx.fillStyle = glowHex;
        ctx.shadowColor = glowHex;
        ctx.shadowBlur = 14;
        ctx.textAlign = 'center';
        ctx.fillText('VAREN', 0, 22);
        ctx.restore();
      }

      tex.needsUpdate = true;
    });
  }

  function drawStar(ctx, cx, cy, spikes, outerRadius, innerRadius) {
    let rot = Math.PI / 2 * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerRadius);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
      rot += step;
    }
    ctx.lineTo(cx, cy - outerRadius);
    ctx.closePath();
    ctx.fill();
  }

  function drawHeart(ctx, cx, cy, size) {
    ctx.beginPath();
    const topCurveHeight = size * 0.3;
    ctx.moveTo(cx, cy + topCurveHeight);
    ctx.bezierCurveTo(cx, cy, cx - size, cy, cx - size, cy + topCurveHeight);
    ctx.bezierCurveTo(cx - size, cy + (size + topCurveHeight) / 2, cx, cy + (size + topCurveHeight) / 1.4, cx, cy + size);
    ctx.bezierCurveTo(cx, cy + (size + topCurveHeight) / 1.4, cx + size, cy + (size + topCurveHeight) / 2, cx + size, cy + topCurveHeight);
    ctx.bezierCurveTo(cx + size, cy, cx, cy, cx, cy + topCurveHeight);
    ctx.closePath();
    ctx.fill();
  }

  function drawVarenBlushMarks(ctx, leftEyeX, rightEyeX, y, blushColor, glowColor) {
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      const bx = leftEyeX - 58 + i * 32;
      const by = y + Math.abs(i) * 4;
      ctx.shadowColor = blushColor;
      ctx.shadowBlur = 22;
      ctx.strokeStyle = blushColor;
      ctx.lineWidth = 17;
      ctx.beginPath();
      ctx.moveTo(bx + 10, by - 14);
      ctx.lineTo(bx - 10, by + 14);
      ctx.stroke();

      ctx.shadowBlur = 6;
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(bx + 8, by - 12);
      ctx.lineTo(bx - 8, by + 12);
      ctx.stroke();
    }
    for (let i = -1; i <= 1; i++) {
      const bx = rightEyeX + 58 + i * 32;
      const by = y + Math.abs(i) * 4;
      ctx.shadowColor = blushColor;
      ctx.shadowBlur = 22;
      ctx.strokeStyle = blushColor;
      ctx.lineWidth = 17;
      ctx.beginPath();
      ctx.moveTo(bx - 10, by - 14);
      ctx.lineTo(bx + 10, by + 14);
      ctx.stroke();

      ctx.shadowBlur = 6;
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(bx - 8, by - 12);
      ctx.lineTo(bx + 8, by + 12);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlushHappyArchEye(ctx, cx, cy, archW, archH, thickness, tiltRad, mainColor) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tiltRad);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const hw = archW * 0.5;
    const startY = archH * 0.34;
    const controlY = -archH * 0.86;

    ctx.shadowColor = mainColor;
    ctx.shadowBlur = 55;
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = thickness * 1.08;
    ctx.beginPath();
    ctx.moveTo(-hw, startY);
    ctx.bezierCurveTo(-hw * 0.92, controlY, hw * 0.92, controlY, hw, startY);
    ctx.stroke();

    ctx.shadowBlur = 28;
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = thickness * 0.92;
    ctx.beginPath();
    ctx.moveTo(-hw, startY);
    ctx.bezierCurveTo(-hw * 0.92, controlY, hw * 0.92, controlY, hw, startY);
    ctx.stroke();

    ctx.shadowBlur = 12;
    ctx.strokeStyle = '#fff9db';
    ctx.lineWidth = thickness * 0.48;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.98, startY - 2);
    ctx.bezierCurveTo(-hw * 0.88, controlY + 6, hw * 0.88, controlY + 6, hw * 0.98, startY - 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawAngryVeinSymbol(ctx, cx, cy, size, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 24;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2 + Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(-size * 0.32, -size * 0.85);
      ctx.quadraticCurveTo(0, -size * 0.32, size * 0.32, -size * 0.85);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function updateVisorScreen(t) {
    const w = visorCanvas.width;   // 1024
    const h = visorCanvas.height;  // 768

    const bgGrad = vCtx.createRadialGradient(w * 0.5, h * 0.54, 40, w * 0.5, h * 0.5, w * 0.62);
    bgGrad.addColorStop(0, '#18110b');
    bgGrad.addColorStop(0.65, '#090605');
    bgGrad.addColorStop(1, '#030203');
    vCtx.fillStyle = bgGrad;
    vCtx.fillRect(0, 0, w, h);

    let mainColor = state.ledBaseColor;
    let blushCol = state.blushColor;
    if (state.emotion === 'love') {
      mainColor = '#ff4fd8';
      blushCol = '#ff2d55';
    }

    const rimGlow = vCtx.createRadialGradient(w * 0.5, h * 0.48, w * 0.28, w * 0.5, h * 0.5, w * 0.52);
    rimGlow.addColorStop(0, 'rgba(0,0,0,0)');
    rimGlow.addColorStop(0.82, 'rgba(0,0,0,0)');
    rimGlow.addColorStop(1, hexToRgba(mainColor, 0.22));
    vCtx.fillStyle = rimGlow;
    vCtx.fillRect(0, 0, w, h);

    // Curved Studio Glass Reflections
    vCtx.save();
    const glassGrad1 = vCtx.createLinearGradient(140, 40, 460, 250);
    glassGrad1.addColorStop(0, 'rgba(210, 230, 255, 0.22)');
    glassGrad1.addColorStop(0.5, 'rgba(210, 230, 255, 0.07)');
    glassGrad1.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    vCtx.fillStyle = glassGrad1;
    vCtx.beginPath();
    vCtx.ellipse(310, 128, 225, 76, -0.24, 0, Math.PI * 2);
    vCtx.fill();
    vCtx.restore();

    const ox = state.eyeTracking ? state.lookTarget.x * 44 : 0;
    const oy = state.eyeTracking ? -state.lookTarget.y * 30 : 0;

    const leftEyeX = 316 + ox;
    const rightEyeX = 708 + ox;
    const eyeY = 350 + oy;
    const mouthX = 512 + ox * 0.65;
    const mouthY = 448 + oy * 0.65;

    vCtx.save();
    vCtx.shadowColor = mainColor;
    vCtx.shadowBlur = 45;
    vCtx.strokeStyle = mainColor;
    vCtx.fillStyle = mainColor;
    vCtx.lineCap = 'round';
    vCtx.lineJoin = 'round';

    if (state.ultronMode) {
      // Menacing crimson Ultron optical slits (sharp angled brow + inner ember core)
      const pulse = 1 + Math.sin(t * 14) * 0.06;
      vCtx.save();
      vCtx.shadowColor = mainColor;
      vCtx.shadowBlur = 55;
      [-1, 1].forEach((side) => {
        const cx = side < 0 ? leftEyeX : rightEyeX;
        const cy = eyeY + 8;
        vCtx.save();
        vCtx.translate(cx, cy);
        vCtx.scale(side, 1);
        vCtx.beginPath();
        vCtx.moveTo(-92, -38 * pulse);
        vCtx.lineTo(86, 6);
        vCtx.lineTo(74, 34 * pulse);
        vCtx.lineTo(-76, 10);
        vCtx.closePath();
        vCtx.fillStyle = mainColor;
        vCtx.fill();

        vCtx.beginPath();
        vCtx.moveTo(-64, -18);
        vCtx.lineTo(66, 10);
        vCtx.lineTo(54, 24);
        vCtx.lineTo(-56, 2);
        vCtx.closePath();
        vCtx.fillStyle = '#ffd5d0';
        vCtx.fill();
        vCtx.restore();
      });

      // Stark mechanical ventilator mouth grille
      vCtx.strokeStyle = mainColor;
      vCtx.lineWidth = 14;
      vCtx.beginPath();
      vCtx.moveTo(mouthX - 76, mouthY + 26);
      vCtx.lineTo(mouthX - 28, mouthY + 14);
      vCtx.lineTo(mouthX + 28, mouthY + 14);
      vCtx.lineTo(mouthX + 76, mouthY + 26);
      vCtx.stroke();
      vCtx.restore();
      vCtx.restore();
      visorTexture.needsUpdate = true;
      return;
    }

    if (state.customEyeVar || state.customMouthVar) {
      const eVar = state.customEyeVar || 'arch';
      const mVar = state.customMouthVar || 'smile';

      if (eVar === 'arch') {
        drawPlushHappyArchEye(vCtx, leftEyeX, eyeY, 144, 178, 72, 0.04, mainColor);
        drawPlushHappyArchEye(vCtx, rightEyeX, eyeY, 144, 178, 72, -0.04, mainColor);
      } else if (eVar === 'oval') {
        vCtx.beginPath();
        vCtx.ellipse(leftEyeX, eyeY, 44, 68, 0, 0, Math.PI * 2);
        vCtx.fill();
        vCtx.beginPath();
        vCtx.ellipse(rightEyeX, eyeY, 44, 68, 0, 0, Math.PI * 2);
        vCtx.fill();
      } else if (eVar === 'angled') {
        vCtx.beginPath();
        vCtx.ellipse(leftEyeX, eyeY, 64, 34, 0.45, 0, Math.PI * 2);
        vCtx.fill();
        vCtx.beginPath();
        vCtx.ellipse(rightEyeX, eyeY, 64, 34, -0.45, 0, Math.PI * 2);
        vCtx.fill();
      } else if (eVar === 'chevron') {
        vCtx.lineWidth = 38;
        vCtx.beginPath();
        vCtx.moveTo(leftEyeX - 55, eyeY - 40);
        vCtx.lineTo(leftEyeX + 48, eyeY);
        vCtx.lineTo(leftEyeX - 55, eyeY + 40);
        vCtx.stroke();
        vCtx.beginPath();
        vCtx.moveTo(rightEyeX + 55, eyeY - 40);
        vCtx.lineTo(rightEyeX - 48, eyeY);
        vCtx.lineTo(rightEyeX + 55, eyeY + 40);
        vCtx.stroke();
      } else if (eVar === 'sleep') {
        vCtx.lineWidth = 38;
        vCtx.beginPath();
        vCtx.arc(leftEyeX, eyeY - 12, 74, 0.15 * Math.PI, 0.85 * Math.PI, false);
        vCtx.stroke();
        vCtx.beginPath();
        vCtx.arc(rightEyeX, eyeY - 12, 74, 0.15 * Math.PI, 0.85 * Math.PI, false);
        vCtx.stroke();
      } else if (eVar === 'star') {
        drawStar(vCtx, leftEyeX, eyeY, 5, 86, 38);
        drawStar(vCtx, rightEyeX, eyeY, 5, 86, 38);
      }

      if (mVar === 'smile') {
        vCtx.lineWidth = 24;
        vCtx.beginPath();
        vCtx.arc(mouthX, mouthY - 10, 50, 0.18 * Math.PI, 0.82 * Math.PI, false);
        vCtx.stroke();
      } else if (mVar === 'grin') {
        vCtx.beginPath();
        vCtx.arc(mouthX, mouthY - 4, 62, 0, Math.PI, false);
        vCtx.closePath();
        vCtx.fill();
      } else if (mVar === 'tongue') {
        vCtx.beginPath();
        vCtx.moveTo(mouthX - 44, mouthY - 12);
        vCtx.lineTo(mouthX + 44, mouthY - 12);
        vCtx.quadraticCurveTo(mouthX + 44, mouthY + 62, mouthX, mouthY + 62);
        vCtx.quadraticCurveTo(mouthX - 44, mouthY + 62, mouthX - 44, mouthY - 12);
        vCtx.fill();
      } else if (mVar === 'diamond') {
        vCtx.beginPath();
        vCtx.moveTo(mouthX, mouthY - 22);
        vCtx.lineTo(mouthX + 36, mouthY + 18);
        vCtx.lineTo(mouthX, mouthY + 58);
        vCtx.lineTo(mouthX - 36, mouthY + 18);
        vCtx.closePath();
        vCtx.fill();
      } else if (mVar === 'frown') {
        vCtx.lineWidth = 24;
        vCtx.beginPath();
        vCtx.arc(mouthX, mouthY + 68, 56, 1.2 * Math.PI, 1.8 * Math.PI, false);
        vCtx.stroke();
      } else if (mVar === 'ring') {
        vCtx.lineWidth = 18;
        vCtx.beginPath();
        vCtx.arc(mouthX, mouthY + 20, 38, 0, Math.PI * 2);
        vCtx.stroke();
        vCtx.beginPath();
        vCtx.arc(mouthX, mouthY + 20, 14, 0, Math.PI * 2);
        vCtx.fill();
      }

      drawVarenBlushMarks(vCtx, leftEyeX, rightEyeX, eyeY + 124, blushCol, mainColor);
      vCtx.restore();
      visorTexture.needsUpdate = true;
      return;
    }

    const blinkSquash = state.isBlinking ? 0.12 : 1.0;
    const emo = state.boopReaction > 0 ? 'surprised' : state.emotion;

    if (emo === 'default') {
      if (state.isBlinking) {
        vCtx.lineWidth = 40;
        vCtx.beginPath();
        vCtx.arc(leftEyeX, eyeY + 25, 72, 0.12 * Math.PI, 0.88 * Math.PI, false);
        vCtx.stroke();
        vCtx.beginPath();
        vCtx.arc(rightEyeX, eyeY + 25, 72, 0.12 * Math.PI, 0.88 * Math.PI, false);
        vCtx.stroke();
      } else {
        drawPlushHappyArchEye(vCtx, leftEyeX, eyeY, 144, 178, 72, 0.04, mainColor);
        drawPlushHappyArchEye(vCtx, rightEyeX, eyeY, 144, 178, 72, -0.04, mainColor);
      }
      vCtx.lineWidth = 22;
      vCtx.beginPath();
      vCtx.arc(mouthX, mouthY - 12, 48, 0.18 * Math.PI, 0.82 * Math.PI, false);
      vCtx.stroke();
      drawVarenBlushMarks(vCtx, leftEyeX, rightEyeX, eyeY + 124, blushCol, mainColor);

    } else if (emo === 'happy') {
      if (state.isBlinking) {
        vCtx.lineWidth = 38;
        vCtx.beginPath();
        vCtx.arc(leftEyeX, eyeY + 20, 74, 0.12 * Math.PI, 0.88 * Math.PI, false);
        vCtx.stroke();
        vCtx.beginPath();
        vCtx.arc(rightEyeX, eyeY + 20, 74, 0.12 * Math.PI, 0.88 * Math.PI, false);
        vCtx.stroke();
      } else {
        drawPlushHappyArchEye(vCtx, leftEyeX, eyeY + 10, 156, 130, 56, 0.02, mainColor);
        drawPlushHappyArchEye(vCtx, rightEyeX, eyeY + 10, 156, 130, 56, -0.02, mainColor);
      }
      vCtx.fillStyle = mainColor;
      vCtx.beginPath();
      vCtx.arc(mouthX, mouthY - 2, 58, 0, Math.PI, false);
      vCtx.closePath();
      vCtx.fill();

      vCtx.fillStyle = '#fff9db';
      vCtx.beginPath();
      vCtx.arc(mouthX, mouthY + 2, 34, 0.05 * Math.PI, 0.95 * Math.PI, false);
      vCtx.closePath();
      vCtx.fill();

      drawVarenBlushMarks(vCtx, leftEyeX, rightEyeX, eyeY + 124, blushCol, mainColor);

    } else if (emo === 'excited') {
      const pulse = 1 + Math.sin(t * 12) * 0.10;
      drawStar(vCtx, leftEyeX, eyeY, 5, 92 * pulse * blinkSquash, 40 * pulse);
      drawStar(vCtx, rightEyeX, eyeY, 5, 92 * pulse * blinkSquash, 40 * pulse);

      vCtx.fillStyle = '#fff9db';
      drawStar(vCtx, leftEyeX, eyeY, 5, 44 * pulse * blinkSquash, 20 * pulse);
      drawStar(vCtx, rightEyeX, eyeY, 5, 44 * pulse * blinkSquash, 20 * pulse);

      vCtx.fillStyle = mainColor;
      vCtx.beginPath();
      vCtx.moveTo(mouthX - 42, mouthY - 8);
      vCtx.lineTo(mouthX + 42, mouthY - 8);
      vCtx.quadraticCurveTo(mouthX + 42, mouthY + 64, mouthX, mouthY + 64);
      vCtx.quadraticCurveTo(mouthX - 42, mouthY + 64, mouthX - 42, mouthY - 8);
      vCtx.fill();

      drawVarenBlushMarks(vCtx, leftEyeX, rightEyeX, eyeY + 124, blushCol, mainColor);

    } else if (emo === 'thinking') {
      vCtx.fillStyle = mainColor;
      vCtx.beginPath();
      vCtx.ellipse(leftEyeX, eyeY + 4, 46, 68 * blinkSquash, 0, 0, Math.PI * 2);
      vCtx.fill();

      vCtx.fillStyle = '#fff9db';
      vCtx.beginPath();
      vCtx.ellipse(leftEyeX, eyeY + 4, 20, 34 * blinkSquash, 0, 0, Math.PI * 2);
      vCtx.fill();

      vCtx.strokeStyle = mainColor;
      vCtx.lineWidth = 42;
      vCtx.beginPath();
      vCtx.moveTo(rightEyeX + 54, eyeY - 44);
      vCtx.lineTo(rightEyeX - 46, eyeY + 4);
      vCtx.lineTo(rightEyeX + 54, eyeY + 52);
      vCtx.stroke();

      vCtx.lineWidth = 20;
      vCtx.beginPath();
      vCtx.arc(mouthX, mouthY + 4, 38, 0.2 * Math.PI, 0.8 * Math.PI, false);
      vCtx.stroke();

      drawVarenBlushMarks(vCtx, leftEyeX, rightEyeX, eyeY + 124, blushCol, mainColor);

    } else if (emo === 'sad') {
      vCtx.save();
      vCtx.translate(leftEyeX, eyeY + 12);
      vCtx.rotate(0.42);
      vCtx.fillStyle = mainColor;
      vCtx.beginPath();
      vCtx.ellipse(0, 0, 62, 36, 0, 0, Math.PI * 2);
      vCtx.fill();
      vCtx.restore();

      vCtx.save();
      vCtx.translate(rightEyeX, eyeY + 12);
      vCtx.rotate(-0.42);
      vCtx.fillStyle = mainColor;
      vCtx.beginPath();
      vCtx.ellipse(0, 0, 62, 36, 0, 0, Math.PI * 2);
      vCtx.fill();
      vCtx.restore();

      vCtx.lineWidth = 22;
      vCtx.beginPath();
      vCtx.arc(mouthX, mouthY + 58, 44, Math.PI * 1.22, Math.PI * 1.78, false);
      vCtx.stroke();

      drawVarenBlushMarks(vCtx, leftEyeX, rightEyeX, eyeY + 124, blushCol, mainColor);

    } else if (emo === 'surprised') {
      const jitterX = Math.sin(t * 30) * 2.5;
      vCtx.fillStyle = mainColor;
      vCtx.beginPath();
      vCtx.ellipse(leftEyeX + jitterX, eyeY, 46, 72, 0, 0, Math.PI * 2);
      vCtx.fill();
      vCtx.beginPath();
      vCtx.ellipse(rightEyeX + jitterX, eyeY, 46, 72, 0, 0, Math.PI * 2);
      vCtx.fill();

      vCtx.fillStyle = '#fff9db';
      vCtx.beginPath();
      vCtx.ellipse(leftEyeX + jitterX, eyeY, 20, 38, 0, 0, Math.PI * 2);
      vCtx.fill();
      vCtx.beginPath();
      vCtx.ellipse(rightEyeX + jitterX, eyeY, 20, 38, 0, 0, Math.PI * 2);
      vCtx.fill();

      vCtx.fillStyle = mainColor;
      vCtx.beginPath();
      vCtx.ellipse(mouthX, mouthY + 26, 24, 32, 0, 0, Math.PI * 2);
      vCtx.fill();

      drawVarenBlushMarks(vCtx, leftEyeX, rightEyeX, eyeY + 124, blushCol, mainColor);

    } else if (emo === 'angry') {
      vCtx.save();
      vCtx.translate(leftEyeX, eyeY + 22);
      vCtx.rotate(0.45);
      vCtx.fillStyle = mainColor;
      vCtx.beginPath();
      vCtx.ellipse(0, 0, 68, 34, 0, 0, Math.PI * 2);
      vCtx.fill();
      vCtx.restore();

      vCtx.save();
      vCtx.translate(rightEyeX, eyeY + 22);
      vCtx.rotate(-0.45);
      vCtx.fillStyle = mainColor;
      vCtx.beginPath();
      vCtx.ellipse(0, 0, 68, 34, 0, 0, Math.PI * 2);
      vCtx.fill();
      vCtx.restore();

      const veinPulse = 1 + Math.sin(t * 10) * 0.08;
      drawAngryVeinSymbol(vCtx, rightEyeX + 78, eyeY - 125, 48 * veinPulse, mainColor);

      vCtx.lineWidth = 20;
      vCtx.beginPath();
      vCtx.arc(mouthX, mouthY + 18, 34, 0.2 * Math.PI, 0.8 * Math.PI, false);
      vCtx.stroke();

      drawVarenBlushMarks(vCtx, leftEyeX, rightEyeX, eyeY + 124, blushCol, mainColor);

    } else if (emo === 'sleepy') {
      vCtx.lineWidth = 40;
      vCtx.beginPath();
      vCtx.arc(leftEyeX, eyeY - 10, 74, 0.16 * Math.PI, 0.84 * Math.PI, false);
      vCtx.stroke();
      vCtx.beginPath();
      vCtx.arc(rightEyeX, eyeY - 10, 74, 0.16 * Math.PI, 0.84 * Math.PI, false);
      vCtx.stroke();

      vCtx.lineWidth = 20;
      vCtx.beginPath();
      vCtx.arc(mouthX, mouthY + 12, 38, 0.2 * Math.PI, 0.8 * Math.PI, false);
      vCtx.stroke();

      drawVarenBlushMarks(vCtx, leftEyeX, rightEyeX, eyeY + 124, blushCol, mainColor);

    } else if (emo === 'love') {
      const beat = 1 + Math.abs(Math.sin(t * 7)) * 0.18;
      drawHeart(vCtx, leftEyeX, eyeY - 72 * beat, 102 * beat);
      drawHeart(vCtx, rightEyeX, eyeY - 72 * beat, 102 * beat);
      vCtx.lineWidth = 24;
      vCtx.beginPath();
      vCtx.arc(mouthX - 38, mouthY + 4, 38, 0.1 * Math.PI, 0.95 * Math.PI, false);
      vCtx.arc(mouthX + 38, mouthY + 4, 38, 0.05 * Math.PI, 0.9 * Math.PI, false);
      vCtx.stroke();
      drawVarenBlushMarks(vCtx, leftEyeX, rightEyeX, eyeY + 124, '#ff2d55', '#ff9ebb');

    } else if (emo === 'wink') {
      vCtx.lineWidth = 42;
      vCtx.beginPath();
      vCtx.moveTo(leftEyeX - 68, eyeY - 42);
      vCtx.lineTo(leftEyeX + 62, eyeY + 8);
      vCtx.lineTo(leftEyeX - 68, eyeY + 54);
      vCtx.stroke();
      drawPlushHappyArchEye(vCtx, rightEyeX, eyeY, 144, 178, 72, -0.04, mainColor);
      vCtx.lineWidth = 22;
      vCtx.beginPath();
      vCtx.arc(mouthX, mouthY - 8, 56, 0.1 * Math.PI, 0.88 * Math.PI, false);
      vCtx.stroke();
      drawVarenBlushMarks(vCtx, leftEyeX, rightEyeX, eyeY + 124, blushCol, mainColor);

    } else if (emo === 'cool') {
      vCtx.fillStyle = mainColor;
      fillRoundedRect(vCtx, leftEyeX - 118, eyeY - 50, 224, 110, 24);
      fillRoundedRect(vCtx, rightEyeX - 104, eyeY - 50, 224, 110, 24);
      vCtx.fillRect(leftEyeX + 92, eyeY - 38, 110, 22);
      vCtx.strokeStyle = '#ffffff';
      vCtx.lineWidth = 14;
      vCtx.beginPath();
      vCtx.moveTo(leftEyeX - 62, eyeY + 34);
      vCtx.lineTo(leftEyeX + 12, eyeY - 30);
      vCtx.moveTo(rightEyeX - 42, eyeY + 34);
      vCtx.lineTo(rightEyeX + 32, eyeY - 30);
      vCtx.stroke();
      vCtx.strokeStyle = mainColor;
      vCtx.lineWidth = 22;
      vCtx.beginPath();
      vCtx.arc(mouthX + 14, mouthY + 8, 58, 0.15 * Math.PI, 0.78 * Math.PI, false);
      vCtx.stroke();

    } else if (emo === 'dizzy') {
      vCtx.lineWidth = 24;
      for (const ex of [leftEyeX, rightEyeX]) {
        vCtx.beginPath();
        for (let a = 0; a < Math.PI * 4.5; a += 0.2) {
          const r = a * 6.6;
          const px = ex + Math.cos(a + t * 8) * r;
          const py = eyeY + Math.sin(a + t * 8) * r;
          if (a === 0) vCtx.moveTo(px, py);
          else vCtx.lineTo(px, py);
        }
        vCtx.stroke();
      }
      vCtx.beginPath();
      for (let x = -100; x <= 100; x += 8) {
        const py = mouthY + 28 + Math.sin(x * 0.06 + t * 12) * 18;
        if (x === -100) vCtx.moveTo(mouthX + x, py);
        else vCtx.lineTo(mouthX + x, py);
      }
      vCtx.stroke();
    }

    vCtx.restore();
    visorTexture.needsUpdate = true;
  }

  // ==========================================================================
  // 3. VAREN MATERIALS & HOLOGRAM PROP MATERIALS
  // ==========================================================================
  const mats = lite ? {
    pearlArmor: new THREE.MeshLambertMaterial({ color: 0xfcfaf5 }),
    darkChassis: new THREE.MeshLambertMaterial({ color: 0x181411 }),
    goldTrim: new THREE.MeshLambertMaterial({ color: 0xf59e0b }),
    energyGlow: new THREE.MeshLambertMaterial({
      color: 0xffbe2e,
      emissive: 0xffaa00,
      emissiveIntensity: 1.35
    }),
    haloAura: new THREE.MeshBasicMaterial({
      color: 0xffbe2e,
      transparent: true,
      opacity: 0.32
    }),
    holoGlass: new THREE.MeshBasicMaterial({
      color: 0xffbe2e,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide
    }),
    emblemMat: new THREE.MeshLambertMaterial({
      map: emblemTexture,
      emissive: 0xffffff,
      emissiveMap: emblemTexture,
      emissiveIntensity: 0.95
    }),
    wingMatL: new THREE.MeshBasicMaterial({
      map: wingTexL,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false
    }),
    wingMatR: new THREE.MeshBasicMaterial({
      map: wingTexR,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false
    }),
    visorScreen: new THREE.MeshBasicMaterial({
      map: visorTexture,
      side: THREE.DoubleSide
    })
  } : {
    pearlArmor: new THREE.MeshPhysicalMaterial({
      color: 0xfcfaf5,
      metalness: 0.08,
      roughness: 0.14,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08
    }),
    darkChassis: new THREE.MeshStandardMaterial({
      color: 0x181411,
      metalness: 0.58,
      roughness: 0.22
    }),
    goldTrim: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      metalness: 0.80,
      roughness: 0.16
    }),
    energyGlow: new THREE.MeshStandardMaterial({
      color: 0xffbe2e,
      emissive: 0xffaa00,
      emissiveIntensity: 1.35,
      roughness: 0.15
    }),
    haloAura: new THREE.MeshBasicMaterial({
      color: 0xffbe2e,
      transparent: true,
      opacity: 0.32
    }),
    holoGlass: new THREE.MeshBasicMaterial({
      color: 0xffbe2e,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide
    }),
    emblemMat: new THREE.MeshStandardMaterial({
      map: emblemTexture,
      emissive: 0xffffff,
      emissiveMap: emblemTexture,
      emissiveIntensity: 0.95,
      roughness: 0.2
    }),
    wingMatL: new THREE.MeshBasicMaterial({
      map: wingTexL,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false
    }),
    wingMatR: new THREE.MeshBasicMaterial({
      map: wingTexR,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false
    }),
    visorScreen: new THREE.MeshBasicMaterial({
      map: visorTexture,
      side: THREE.DoubleSide
    })
  };

  updateEmblemAndWingTextures(state.ledBaseColor, state.trimColor);

  // ==========================================================================
  // 4. BUILD "VAREN" 3D MODEL + HOLOGRAM PROPS
  // ==========================================================================
  const robot = {
    root: new THREE.Group(),
    pelvis: new THREE.Group(),
    torso: new THREE.Group(),
    head: new THREE.Group(),
    haloGroup: new THREE.Group(),
    leftEarFin: new THREE.Group(),
    rightEarFin: new THREE.Group(),
    leftWing: new THREE.Group(),
    rightWing: new THREE.Group(),
    leftShoulder: new THREE.Group(),
    leftElbow: new THREE.Group(),
    leftWrist: new THREE.Group(),
    rightShoulder: new THREE.Group(),
    rightElbow: new THREE.Group(),
    rightWrist: new THREE.Group(),
    leftHip: new THREE.Group(),
    leftKnee: new THREE.Group(),
    leftAnkle: new THREE.Group(),
    rightHip: new THREE.Group(),
    rightKnee: new THREE.Group(),
    rightAnkle: new THREE.Group(),
    leftFingers: [],
    rightFingers: [],
    visorMesh: null,
    chestOrb: null,
    laptopProp: new THREE.Group(),
    bookProp: new THREE.Group(),
    hoverRingsProp: new THREE.Group(),
    questionBadge: null,
    exclaimBadge: null
  };

  function shadowMesh(geo, mat) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  function createRoundedBoxGeo(w, h, d, r = 0.06, segs = 4) {
    const shape = new THREE.Shape();
    const eps = 0.00001;
    const radius = Math.min(r, w / 2 - eps, h / 2 - eps);
    const bevThick = Math.min(radius, d * 0.42);
    const extDepth = Math.max(0.002, d - bevThick * 2);

    shape.absarc(eps, eps, eps, -Math.PI / 2, -Math.PI, true);
    shape.absarc(eps, h - radius * 2, eps, Math.PI, Math.PI / 2, true);
    shape.absarc(w - radius * 2, h - radius * 2, eps, Math.PI / 2, 0, true);
    shape.absarc(w - radius * 2, eps, eps, 0, -Math.PI / 2, true);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: extDepth,
      bevelEnabled: true,
      bevelSegments: segs,
      steps: 1,
      bevelSize: radius,
      bevelThickness: bevThick,
      curveSegments: segs * 2
    });
    geo.center();
    return geo;
  }

  function createCurvedLimbGeo(height, radSegments, heightSegments, profileFn) {
    const geo = new THREE.CylinderGeometry(1, 1, height, radSegments, heightSegments, false);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const t = Math.max(0, Math.min(1, (height * 0.5 - vy) / height));
      const { rx, rz, offsetX, offsetZ } = profileFn(t);
      pos.setX(i, vx * rx + (offsetX || 0));
      pos.setZ(i, vz * rz + (offsetZ || 0));
    }
    geo.computeVertexNormals();
    return geo;
  }

  const PELVIS_REST_Y = 1.44;

  // --- 4A. SLIM PELVIS, NARROW HOURGLASS WAIST & FRONT/BACK SCULPTED TORSO ---
  robot.pelvis.position.set(0, PELVIS_REST_Y, 0);
  robot.root.add(robot.pelvis);

  const pelvisGeo = new THREE.SphereGeometry(0.22, 36, 28);
  const pPos = pelvisGeo.attributes.position;
  for (let i = 0; i < pPos.count; i++) {
    let x = pPos.getX(i);
    let y = pPos.getY(i);
    let z = pPos.getZ(i);
    const widthScale = y < 0 ? 0.65 + (y + 0.22) * 1.4 : 0.92;
    x *= widthScale;
    y *= 0.88;
    z *= 0.82;
    pPos.setXYZ(i, x, y, z);
  }
  pelvisGeo.computeVertexNormals();
  robot.pelvis.add(shadowMesh(pelvisGeo, mats.pearlArmor));

  for (const side of [-1, 1]) {
    const beltCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.06, 0.185),
      new THREE.Vector3(side * 0.13, 0.05, 0.165),
      new THREE.Vector3(side * 0.20, 0.12, 0.02),
      new THREE.Vector3(0, 0.08, -0.17)
    ]);
    robot.pelvis.add(new THREE.Mesh(new THREE.TubeGeometry(beltCurve, 20, 0.012, 8, false), mats.goldTrim));
  }

  const waistCoreGeo = createCurvedLimbGeo(0.22, 28, 10, (t) => {
    const waistPinch = 0.13 + Math.pow(t - 0.5, 2) * 0.14;
    return { rx: waistPinch, rz: waistPinch * 0.84, offsetX: 0, offsetZ: 0 };
  });
  const waistCore = shadowMesh(waistCoreGeo, mats.darkChassis);
  waistCore.position.set(0, 0.16, 0);
  robot.pelvis.add(waistCore);

  robot.torso.position.set(0, 0.20, 0);
  robot.pelvis.add(robot.torso);

  const innerTorsoGeo = createCurvedLimbGeo(0.54, 32, 16, (t) => {
    const r = 0.135 + Math.pow(1 - t, 1.35) * 0.21;
    const zCurve = Math.sin((1 - t) * Math.PI) * 0.025;
    return { rx: r * 1.04, rz: r * 0.78, offsetX: 0, offsetZ: zCurve };
  });
  const innerTorsoMesh = shadowMesh(innerTorsoGeo, mats.darkChassis);
  innerTorsoMesh.position.set(0, 0.27, 0);
  robot.torso.add(innerTorsoMesh);

  const chestArmorGeo = new THREE.CylinderGeometry(1, 1, 0.58, 48, 24, false);
  const cPos = chestArmorGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const vx = cPos.getX(i);
    const vy = cPos.getY(i);
    const vz = cPos.getZ(i);
    const t = Math.max(0, Math.min(1, (0.29 - vy) / 0.58));
    const rx = 0.12 + Math.pow(1 - t, 1.15) * 0.265;
    const rz = 0.10 + Math.pow(1 - t, 1.1) * 0.195;
    let x = vx * rx;
    const z = vz * rz + Math.sin(t * Math.PI) * 0.035;
    let y = vy;
    if (vz > 0.2 && t > 0.55) {
      const frontFactor = Math.max(0, 1 - Math.abs(vx) * 1.1);
      y -= frontFactor * (t - 0.55) * 0.24;
    }
    if (t > 0.45 && Math.abs(vx) > 0.65) {
      x *= 0.90;
    }
    cPos.setXYZ(i, x, y, z);
  }
  chestArmorGeo.computeVertexNormals();
  const chestArmorMesh = shadowMesh(chestArmorGeo, mats.pearlArmor);
  chestArmorMesh.position.set(0, 0.29, 0.015);
  robot.torso.add(chestArmorMesh);

  for (const side of [-1, 1]) {
    const seamCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.31, 0.52, 0.14),
      new THREE.Vector3(side * 0.23, 0.34, 0.265),
      new THREE.Vector3(side * 0.12, 0.14, 0.225),
      new THREE.Vector3(0, -0.05, 0.165)
    ]);
    robot.torso.add(new THREE.Mesh(new THREE.TubeGeometry(seamCurve, 24, 0.012, 10, false), mats.energyGlow));

    const backSeamCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.22, 0.52, -0.15),
      new THREE.Vector3(side * 0.14, 0.30, -0.20),
      new THREE.Vector3(0, 0.10, -0.16)
    ]);
    robot.torso.add(new THREE.Mesh(new THREE.TubeGeometry(backSeamCurve, 20, 0.011, 8, false), mats.goldTrim));
  }

  const diamondGroup = new THREE.Group();
  diamondGroup.position.set(0, 0.31, 0.265);
  diamondGroup.rotation.x = -0.10;
  robot.torso.add(diamondGroup);

  const outerDiamond = shadowMesh(createRoundedBoxGeo(0.24, 0.24, 0.055, 0.025, 4), mats.goldTrim);
  outerDiamond.rotation.z = Math.PI / 4;
  diamondGroup.add(outerDiamond);

  const innerDiamond = shadowMesh(createRoundedBoxGeo(0.185, 0.185, 0.062, 0.018, 4), mats.darkChassis);
  innerDiamond.rotation.z = Math.PI / 4;
  innerDiamond.position.z = 0.006;
  diamondGroup.add(innerDiamond);

  robot.chestOrb = new THREE.Mesh(new THREE.SphereGeometry(0.072, 28, 28), mats.energyGlow);
  robot.chestOrb.scale.set(1, 1, 0.55);
  robot.chestOrb.position.z = 0.032;
  diamondGroup.add(robot.chestOrb);

  const chestRing = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.008, 14, 32), mats.energyGlow);
  chestRing.position.z = 0.036;
  diamondGroup.add(chestRing);

  const neckMesh = shadowMesh(new THREE.CylinderGeometry(0.095, 0.115, 0.20, 24), mats.darkChassis);
  neckMesh.position.set(0, 0.61, 0);
  robot.torso.add(neckMesh);

  const neckCollar = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.018, 14, 32), mats.goldTrim);
  neckCollar.rotation.x = Math.PI / 2 + 0.08;
  neckCollar.position.set(0, 0.56, 0.01);
  robot.torso.add(neckCollar);

  // --- 4B. TRANSLUCENT STARLIGHT "VAREN" ENERGY CAPE WINGS ---
  function buildWing(side) {
    const wingPivot = new THREE.Group();
    wingPivot.position.set(side * 0.20, 0.50, -0.14);

    const wGeo = new THREE.PlaneGeometry(1.18, 2.45, 14, 24);
    const pos = wGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const ny = (1.225 - py) / 2.45;
      const archZ = Math.sin(ny * Math.PI) * 0.22 - ny * 0.16 + Math.pow(px * 0.5, 2) * 0.14;
      pos.setZ(i, archZ);
    }
    wGeo.computeVertexNormals();

    const wMesh = new THREE.Mesh(wGeo, side < 0 ? mats.wingMatL : mats.wingMatR);
    wMesh.position.set(side * 0.46, -0.96, -0.04);
    wMesh.rotation.z = side * 0.20;
    wMesh.rotation.y = -side * 0.15;
    wingPivot.add(wMesh);

    return wingPivot;
  }

  robot.leftWing = buildWing(-1);
  robot.rightWing = buildWing(1);
  robot.torso.add(robot.leftWing);
  robot.torso.add(robot.rightWing);

  // --- 4C. CURVED HEAD, RECESSED VISOR DOME, BACK PANEL SEAMS, LOTUS PODS & HALO ---
  robot.head.position.set(0, 0.68, 0);
  robot.torso.add(robot.head);

  const headCenterY = 0.48;
  const headRx = 0.65;
  const headRy = 0.52;
  const headRz = 0.55;

  const helmetGeo = new THREE.SphereGeometry(1.0, 64, 48);
  const hPos = helmetGeo.attributes.position;
  const visorHalfW = 0.495;
  const visorHalfH = 0.355;
  const visorOffsetY = -0.02;

  for (let i = 0; i < hPos.count; i++) {
    const ux = hPos.getX(i);
    const uy = hPos.getY(i);
    const uz = hPos.getZ(i);

    const x = ux * headRx;
    const y = uy * headRy;
    let z = uz * headRz;

    if (z > 0.10) {
      const nx = Math.abs(x) / visorHalfW;
      const ny = Math.abs(y - visorOffsetY) / visorHalfH;
      const superDist = Math.pow(nx, 2.3) + Math.pow(ny, 2.3);
      if (superDist < 1.08) {
        const blend = Math.max(0, Math.min(1, (1.08 - superDist) / 0.25));
        const recessedZ = 0.30;
        z = z * (1 - blend) + Math.min(z, recessedZ) * blend;
      }
    }

    hPos.setXYZ(i, x, y, z);
  }
  helmetGeo.computeVertexNormals();

  const helmetMesh = shadowMesh(helmetGeo, mats.pearlArmor);
  helmetMesh.position.set(0, headCenterY, 0);
  robot.head.add(helmetMesh);

  function createCurvedVisorDomeGeo(a, b, zCenter, zEdge, rings = 20, segs = 64) {
    const geo = new THREE.BufferGeometry();
    const vertices = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    function superPoint(theta) {
      const ct = Math.cos(theta);
      const st = Math.sin(theta);
      const p = 0.78;
      return {
        bx: a * Math.sign(ct) * Math.pow(Math.abs(ct), p),
        by: b * Math.sign(st) * Math.pow(Math.abs(st), p)
      };
    }

    for (let r = 0; r <= rings; r++) {
      const frac = Math.max(0.002, r / rings);
      const z = zCenter - (zCenter - zEdge) * (frac * frac);

      for (let s = 0; s <= segs; s++) {
        const theta = (s / segs) * Math.PI * 2;
        const { bx, by } = superPoint(theta);
        const x = bx * frac;
        const y = by * frac;

        vertices.push(x, y, z);

        const nx = x * 0.35;
        const ny = y * 0.35;
        const nz = 1.0;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        normals.push(nx / nLen, ny / nLen, nz / nLen);

        uvs.push((x / (2 * a)) + 0.5, (y / (2 * b)) + 0.5);
      }
    }

    const stride = segs + 1;
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < segs; s++) {
        const i0 = r * stride + s;
        const i1 = i0 + 1;
        const i2 = (r + 1) * stride + s;
        const i3 = i2 + 1;
        indices.push(i0, i2, i1);
        indices.push(i1, i2, i3);
      }
    }

    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return geo;
  }

  const visorDomeGeo = createCurvedVisorDomeGeo(visorHalfW, visorHalfH, 0.568, 0.438, 20, 64);
  robot.visorMesh = new THREE.Mesh(visorDomeGeo, mats.visorScreen);
  robot.visorMesh.position.set(0, headCenterY + visorOffsetY, 0);
  robot.head.add(robot.visorMesh);

  function createCurvedVisorRimMesh(a, b, zEdge, tubeRadius, mat, zOffset = 0) {
    const pts = [];
    const steps = 64;
    const p = 0.78;
    for (let i = 0; i < steps; i++) {
      const theta = (i / steps) * Math.PI * 2;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);
      const x = a * Math.sign(ct) * Math.pow(Math.abs(ct), p);
      const y = b * Math.sign(st) * Math.pow(Math.abs(st), p);
      const z = zEdge + zOffset - 0.045 * (x * x) / (a * a) + 0.015 * (y * y) / (b * b);
      pts.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const geo = new THREE.TubeGeometry(curve, 72, tubeRadius, 16, true);
    const mesh = shadowMesh(geo, mat);
    mesh.position.set(0, headCenterY + visorOffsetY, 0);
    return mesh;
  }

  robot.head.add(createCurvedVisorRimMesh(visorHalfW + 0.008, visorHalfH + 0.008, 0.445, 0.022, mats.goldTrim, 0));
  robot.head.add(createCurvedVisorRimMesh(visorHalfW + 0.032, visorHalfH + 0.032, 0.432, 0.028, mats.pearlArmor, -0.005));

  for (const side of [-1, 1]) {
    const crownSeam = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.14, headCenterY + 0.50, 0.12),
      new THREE.Vector3(side * 0.28, headCenterY + 0.43, 0.34),
      new THREE.Vector3(side * 0.46, headCenterY + 0.25, 0.43)
    ]);
    robot.head.add(new THREE.Mesh(new THREE.TubeGeometry(crownSeam, 20, 0.010, 8, false), mats.goldTrim));

    const backHeadSeam = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.16, headCenterY + 0.48, -0.15),
      new THREE.Vector3(side * 0.28, headCenterY + 0.15, -0.50),
      new THREE.Vector3(side * 0.22, headCenterY - 0.30, -0.44)
    ]);
    robot.head.add(new THREE.Mesh(new THREE.TubeGeometry(backHeadSeam, 20, 0.009, 8, false), mats.goldTrim));
  }

  const crownAccent = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.012, 12, 32), mats.goldTrim);
  crownAccent.rotation.x = Math.PI / 2 - 0.12;
  crownAccent.position.set(0, headCenterY + 0.51, 0.05);
  robot.head.add(crownAccent);

  // Floating Halo Ring Above Head
  robot.haloGroup.position.set(0, headCenterY + 0.68, 0.03);
  robot.haloGroup.rotation.x = 0.18;
  robot.haloGroup.rotation.z = -0.09;
  robot.head.add(robot.haloGroup);

  const haloCore = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.024, 20, 64), mats.energyGlow);
  haloCore.rotation.x = Math.PI / 2;
  robot.haloGroup.add(haloCore);

  const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.046, 16, 48), mats.haloAura);
  haloOuter.rotation.x = Math.PI / 2;
  robot.haloGroup.add(haloOuter);

  function makeBadgeSprite(charStr) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.font = '800 185px Orbitron, Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ffbe2e';
    ctx.shadowBlur = 28;
    ctx.fillStyle = '#ffbe2e';
    ctx.fillText(charStr, 128, 132);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#fff9db';
    ctx.strokeText(charStr, 128, 132);
    const tex = new THREE.CanvasTexture(c);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sp.scale.set(0.42, 0.42, 0.42);
    sp.position.set(0.75, headCenterY + 0.58, 0.25);
    sp.visible = false;
    return sp;
  }

  robot.questionBadge = makeBadgeSprite('?');
  robot.exclaimBadge = makeBadgeSprite('!');
  robot.head.add(robot.questionBadge);
  robot.head.add(robot.exclaimBadge);

  function buildEarPod(side) {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 0.64, headCenterY - 0.01, 0.01);
    earGroup.rotation.z = -side * Math.PI / 2;
    earGroup.rotation.y = side * 0.08;

    const cushion = shadowMesh(new THREE.CylinderGeometry(0.27, 0.29, 0.10, 36), mats.goldTrim);
    cushion.scale.set(1.0, 1.0, 1.12);
    cushion.position.y = 0.03;
    earGroup.add(cushion);

    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.016, 16, 40), mats.energyGlow);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.scale.set(1.0, 1.12, 1.0);
    glowRing.position.y = 0.065;
    earGroup.add(glowRing);

    const emblemCap = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.245, 0.04, 36), mats.emblemMat);
    emblemCap.scale.set(1.0, 1.0, 1.12);
    emblemCap.position.y = 0.082;
    earGroup.add(emblemCap);

    const cheekGuard = shadowMesh(new THREE.ConeGeometry(0.075, 0.20, 12), mats.goldTrim);
    cheekGuard.position.set(-side * 0.12, 0.01, 0.24);
    cheekGuard.rotation.x = 2.5;
    cheekGuard.rotation.z = side * 0.32;
    earGroup.add(cheekGuard);

    const finPivot = new THREE.Group();
    finPivot.position.set(side * 0.57, headCenterY + 0.26, 0.05);
    finPivot.rotation.z = -side * 0.24;

    const outerFinGeo = new THREE.ConeGeometry(0.085, 0.30, 16);
    outerFinGeo.scale(0.52, 1.0, 1.18);
    const outerFin = shadowMesh(outerFinGeo, mats.goldTrim);
    outerFin.position.y = 0.13;
    finPivot.add(outerFin);

    const innerFinGeo = new THREE.ConeGeometry(0.052, 0.22, 12);
    innerFinGeo.scale(0.58, 1.0, 1.12);
    const innerFin = new THREE.Mesh(innerFinGeo, mats.energyGlow);
    innerFin.position.set(-side * 0.015, 0.11, 0.015);
    finPivot.add(innerFin);

    return { earGroup, finPivot };
  }

  const leftEar = buildEarPod(-1);
  robot.head.add(leftEar.earGroup);
  robot.head.add(leftEar.finPivot);
  robot.leftEarFin = leftEar.finPivot;

  const rightEar = buildEarPod(1);
  robot.head.add(rightEar.earGroup);
  robot.head.add(rightEar.finPivot);
  robot.rightEarFin = rightEar.finPivot;

  // --- 4D. SLIM CURVED ARMS & ARTICULATED 5-FINGER HANDS ---
  function buildArm(side) {
    const shoulderGroup = new THREE.Group();
    shoulderGroup.position.set(side * 0.37, 0.48, 0.0);

    const pauldronGeo = new THREE.SphereGeometry(0.135, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.58);
    pauldronGeo.scale(1.18, 0.85, 1.04);
    const pauldron = shadowMesh(pauldronGeo, mats.pearlArmor);
    pauldron.position.set(side * 0.04, 0.03, 0);
    pauldron.rotation.z = -side * 0.48;
    shoulderGroup.add(pauldron);

    const pauldronRim = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.014, 12, 28), mats.goldTrim);
    pauldronRim.position.set(side * 0.04, 0.005, 0);
    pauldronRim.rotation.x = Math.PI / 2;
    pauldronRim.rotation.y = -side * 0.48;
    shoulderGroup.add(pauldronRim);

    const shBall = shadowMesh(new THREE.SphereGeometry(0.098, 24, 24), mats.darkChassis);
    shBall.position.set(side * 0.04, -0.02, 0);
    shoulderGroup.add(shBall);

    const upperArmGeo = createCurvedLimbGeo(0.32, 24, 12, (t) => {
      const r = 0.078 - t * 0.008 + Math.sin(t * Math.PI) * 0.008;
      return { rx: r, rz: r * 1.04, offsetX: 0, offsetZ: 0 };
    });
    const upperArm = shadowMesh(upperArmGeo, mats.pearlArmor);
    upperArm.position.set(side * 0.07, -0.18, 0);
    upperArm.rotation.z = side * 0.08;
    shoulderGroup.add(upperArm);

    const elbowGroup = new THREE.Group();
    elbowGroup.position.set(side * 0.085, -0.35, 0);
    shoulderGroup.add(elbowGroup);

    elbowGroup.add(shadowMesh(new THREE.SphereGeometry(0.076, 20, 20), mats.darkChassis));

    const elbowGlow = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.011, 12, 24), mats.energyGlow);
    elbowGlow.rotation.x = Math.PI / 2;
    elbowGroup.add(elbowGlow);

    const forearmGeo = createCurvedLimbGeo(0.38, 28, 16, (t) => {
      const curveR = 0.078 + Math.sin(t * Math.PI * 0.85) * 0.036;
      const zArch = Math.sin(t * Math.PI) * 0.012;
      return { rx: curveR * 0.94, rz: curveR * 1.08, offsetX: 0, offsetZ: zArch };
    });
    const forearmMesh = shadowMesh(forearmGeo, mats.pearlArmor);
    forearmMesh.position.set(0, -0.21, 0);
    elbowGroup.add(forearmMesh);

    const forearmCrest = shadowMesh(createRoundedBoxGeo(0.03, 0.12, 0.12, 0.01, 2), mats.goldTrim);
    forearmCrest.position.set(side * 0.095, -0.22, 0.015);
    forearmCrest.rotation.x = Math.PI / 4;
    elbowGroup.add(forearmCrest);

    const forearmCrestInner = shadowMesh(createRoundedBoxGeo(0.034, 0.082, 0.082, 0.008, 2), mats.darkChassis);
    forearmCrestInner.position.set(side * 0.097, -0.22, 0.015);
    forearmCrestInner.rotation.x = Math.PI / 4;
    elbowGroup.add(forearmCrestInner);

    const wristCuff = shadowMesh(new THREE.TorusGeometry(0.096, 0.016, 14, 28), mats.goldTrim);
    wristCuff.rotation.x = Math.PI / 2;
    wristCuff.position.set(0, -0.39, 0);
    elbowGroup.add(wristCuff);

    const wristGroup = new THREE.Group();
    wristGroup.position.set(0, -0.41, 0);
    elbowGroup.add(wristGroup);

    const palmMesh = shadowMesh(createRoundedBoxGeo(0.155, 0.135, 0.075, 0.03, 3), mats.pearlArmor);
    palmMesh.position.set(0, -0.07, 0);
    wristGroup.add(palmMesh);

    const knuckleBar = shadowMesh(new THREE.BoxGeometry(0.14, 0.04, 0.062), mats.darkChassis);
    knuckleBar.position.set(0, -0.13, 0);
    wristGroup.add(knuckleBar);

    const palmRing = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.050, 0.018, 24), mats.goldTrim);
    palmRing.rotation.x = Math.PI / 2;
    palmRing.position.set(0, -0.072, 0.035);
    wristGroup.add(palmRing);

    const palmOrb = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.022, 24), mats.energyGlow);
    palmOrb.rotation.x = Math.PI / 2;
    palmOrb.position.set(0, -0.072, 0.037);
    wristGroup.add(palmOrb);

    const fingers = [];
    const fingerRadii = [0.98, 1.08, 1.0, 0.84];

    for (let f = 0; f < 4; f++) {
      const xOffset = -side * (0.054 - f * 0.036);
      const fanAngle = -side * (0.15 - f * 0.10);

      const fRoot = new THREE.Group();
      fRoot.position.set(xOffset, -0.14, 0);
      fRoot.rotation.z = fanAngle;

      fRoot.add(shadowMesh(new THREE.SphereGeometry(0.016, 12, 12), mats.darkChassis));

      const seg1 = shadowMesh(new THREE.CylinderGeometry(0.016, 0.015, 0.058 * fingerRadii[f], 12), mats.pearlArmor);
      seg1.position.y = -0.032 * fingerRadii[f];
      fRoot.add(seg1);

      const fTipGroup = new THREE.Group();
      fTipGroup.position.y = -0.064 * fingerRadii[f];
      fRoot.add(fTipGroup);

      fTipGroup.add(shadowMesh(new THREE.SphereGeometry(0.014, 12, 12), mats.darkChassis));

      const seg2 = shadowMesh(new THREE.CylinderGeometry(0.014, 0.012, 0.050 * fingerRadii[f], 12), mats.pearlArmor);
      seg2.position.y = -0.027 * fingerRadii[f];
      fTipGroup.add(seg2);

      const tipCap = shadowMesh(new THREE.SphereGeometry(0.012, 12, 12), mats.pearlArmor);
      tipCap.position.y = -0.052 * fingerRadii[f];
      fTipGroup.add(tipCap);

      wristGroup.add(fRoot);
      fingers.push({ root: fRoot, tip: fTipGroup, isThumb: false, fingerIndex: f, side, fanZ: fanAngle });
    }

    const thumbRoot = new THREE.Group();
    thumbRoot.position.set(-side * 0.082, -0.075, 0.015);
    thumbRoot.rotation.z = -side * 0.65;

    thumbRoot.add(shadowMesh(new THREE.SphereGeometry(0.018, 12, 12), mats.darkChassis));

    const tSeg1 = shadowMesh(new THREE.CylinderGeometry(0.017, 0.015, 0.052, 12), mats.pearlArmor);
    tSeg1.position.y = -0.028;
    thumbRoot.add(tSeg1);

    const thumbTip = new THREE.Group();
    thumbTip.position.y = -0.056;
    thumbRoot.add(thumbTip);

    const tSeg2 = shadowMesh(new THREE.CylinderGeometry(0.015, 0.012, 0.044, 12), mats.pearlArmor);
    tSeg2.position.y = -0.022;
    thumbTip.add(tSeg2);

    const tCap = shadowMesh(new THREE.SphereGeometry(0.012, 12, 12), mats.pearlArmor);
    tCap.position.y = -0.044;
    thumbTip.add(tCap);

    wristGroup.add(thumbRoot);
    fingers.push({ root: thumbRoot, tip: thumbTip, isThumb: true, fingerIndex: 4, side, fanZ: -side * 0.65 });

    return { shoulderGroup, elbowGroup, wristGroup, fingers };
  }

  const leftArm = buildArm(-1);
  robot.torso.add(leftArm.shoulderGroup);
  robot.leftShoulder = leftArm.shoulderGroup;
  robot.leftElbow = leftArm.elbowGroup;
  robot.leftWrist = leftArm.wristGroup;
  robot.leftFingers = leftArm.fingers;

  const rightArm = buildArm(1);
  robot.torso.add(rightArm.shoulderGroup);
  robot.rightShoulder = rightArm.shoulderGroup;
  robot.rightElbow = rightArm.elbowGroup;
  robot.rightWrist = rightArm.wristGroup;
  robot.rightFingers = rightArm.fingers;

  // --- 4E. TALL, SLIM, S-CURVED LEGS & FLARED BOOTS ---
  function buildLeg(side) {
    const hipGroup = new THREE.Group();
    hipGroup.position.set(side * 0.175, -0.04, 0);

    const hipBall = shadowMesh(new THREE.SphereGeometry(0.095, 24, 24), mats.darkChassis);
    hipBall.position.x = side * 0.02;
    hipGroup.add(hipBall);

    const hipRing = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.012, 12, 24), mats.goldTrim);
    hipRing.position.x = side * 0.02;
    hipRing.rotation.x = Math.PI / 2 + side * 0.35;
    hipGroup.add(hipRing);

    const thighLen = 0.52;
    const thighGeo = createCurvedLimbGeo(thighLen, 32, 18, (t) => {
      const r = 0.115 * (1 - t * 0.24) + Math.sin(t * Math.PI) * 0.018;
      const zCurve = Math.sin(t * Math.PI) * 0.022;
      return { rx: r * 0.96, rz: r * 1.08, offsetX: 0, offsetZ: zCurve };
    });
    const thighMesh = shadowMesh(thighGeo, mats.pearlArmor);
    thighMesh.position.set(side * 0.025, -0.28, 0);
    hipGroup.add(thighMesh);

    const thighSeamCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.135, -0.14, 0.02),
      new THREE.Vector3(side * 0.142, -0.26, 0.04),
      new THREE.Vector3(side * 0.118, -0.40, 0.01)
    ]);
    hipGroup.add(new THREE.Mesh(new THREE.TubeGeometry(thighSeamCurve, 16, 0.010, 8, false), mats.energyGlow));

    const kneeGroup = new THREE.Group();
    kneeGroup.position.set(side * 0.025, -0.56, 0);
    hipGroup.add(kneeGroup);

    kneeGroup.add(shadowMesh(new THREE.SphereGeometry(0.088, 24, 24), mats.darkChassis));

    const kneeRing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.014, 12, 24), mats.energyGlow);
    kneeRing.rotation.y = Math.PI / 2;
    kneeGroup.add(kneeRing);

    const ankleGroup = new THREE.Group();
    ankleGroup.position.set(0, -0.04, 0);
    kneeGroup.add(ankleGroup);

    const shinLen = 0.62;
    const shinGeo = createCurvedLimbGeo(shinLen, 36, 24, (t) => {
      const sFlare = Math.pow(t, 1.35);
      const rx = 0.092 + sFlare * 0.125 + Math.sin(t * Math.PI) * 0.012;
      const rz = 0.100 + sFlare * 0.145 + Math.sin(t * Math.PI) * 0.015;
      const zCurve = -Math.sin(t * Math.PI * 0.7) * 0.018 + t * 0.025;
      return { rx, rz, offsetX: 0, offsetZ: zCurve };
    });
    const shinMesh = shadowMesh(shinGeo, mats.pearlArmor);
    shinMesh.position.set(0, -0.33, 0.0);
    ankleGroup.add(shinMesh);

    const shinSeamCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.05, 0.105),
      new THREE.Vector3(0, -0.25, 0.145),
      new THREE.Vector3(0, -0.46, 0.215),
      new THREE.Vector3(0, -0.60, 0.265)
    ]);
    ankleGroup.add(new THREE.Mesh(new THREE.TubeGeometry(shinSeamCurve, 20, 0.011, 8, false), mats.energyGlow));

    const shinBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.022, 28), mats.emblemMat);
    shinBadge.rotation.z = -side * (Math.PI / 2 - 0.22);
    shinBadge.position.set(side * 0.175, -0.36, 0.02);
    ankleGroup.add(shinBadge);

    for (const rSide of [-1, 1]) {
      const ankleDisc = shadowMesh(new THREE.CylinderGeometry(0.098, 0.098, 0.036, 24), mats.darkChassis);
      ankleDisc.rotation.z = Math.PI / 2;
      ankleDisc.position.set(rSide * 0.20, -0.54, -0.02);
      ankleGroup.add(ankleDisc);

      const ankleGlowRing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.018, 14, 28), mats.energyGlow);
      ankleGlowRing.rotation.y = Math.PI / 2;
      ankleGlowRing.position.set(rSide * 0.215, -0.54, -0.02);
      ankleGroup.add(ankleGlowRing);
    }

    const backHeelDisc = shadowMesh(new THREE.CylinderGeometry(0.11, 0.11, 0.035, 24), mats.darkChassis);
    backHeelDisc.rotation.x = Math.PI / 2;
    backHeelDisc.position.set(0, -0.56, -0.21);
    ankleGroup.add(backHeelDisc);

    const backHeelRing = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.018, 14, 28), mats.energyGlow);
    backHeelRing.position.set(0, -0.56, -0.228);
    ankleGroup.add(backHeelRing);

    const footArchMesh = shadowMesh(createRoundedBoxGeo(0.36, 0.15, 0.44, 0.065, 4), mats.pearlArmor);
    footArchMesh.position.set(0, -0.64, 0.05);
    ankleGroup.add(footArchMesh);

    const toeCapGeo = new THREE.SphereGeometry(0.175, 28, 20);
    toeCapGeo.scale(1.02, 0.64, 1.36);
    const toeCapMesh = shadowMesh(toeCapGeo, mats.darkChassis);
    toeCapMesh.position.set(0, -0.68, 0.17);
    ankleGroup.add(toeCapMesh);

    const toeTrim = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.014, 12, 28, Math.PI), mats.goldTrim);
    toeTrim.rotation.x = -0.35;
    toeTrim.position.set(0, -0.66, 0.12);
    ankleGroup.add(toeTrim);

    const soleGlowMesh = new THREE.Mesh(createRoundedBoxGeo(0.33, 0.048, 0.48, 0.02, 3), mats.energyGlow);
    soleGlowMesh.position.set(0, -0.74, 0.10);
    ankleGroup.add(soleGlowMesh);

    return { hipGroup, kneeGroup, ankleGroup };
  }

  const leftLeg = buildLeg(-1);
  robot.pelvis.add(leftLeg.hipGroup);
  robot.leftHip = leftLeg.hipGroup;
  robot.leftKnee = leftLeg.kneeGroup;
  robot.leftAnkle = leftLeg.ankleGroup;

  const rightLeg = buildLeg(1);
  robot.pelvis.add(rightLeg.hipGroup);
  robot.rightHip = rightLeg.hipGroup;
  robot.rightKnee = rightLeg.kneeGroup;
  robot.rightAnkle = rightLeg.ankleGroup;

  // --- 4F. 3D HOLOGRAM PROPS (LAPTOP, BOOK, VORTEX RINGS) ---
  function buildHologramProps() {
    const laptop = robot.laptopProp;
    laptop.position.set(0, 0.72, 0.64);
    laptop.visible = false;

    const kbBase = new THREE.Mesh(createRoundedBoxGeo(0.62, 0.025, 0.42, 0.01, 2), mats.holoGlass);
    kbBase.position.set(0, 0, 0);
    laptop.add(kbBase);

    const kbRim = new THREE.Mesh(createRoundedBoxGeo(0.64, 0.015, 0.44, 0.01, 2), mats.energyGlow);
    kbRim.position.set(0, -0.008, 0);
    laptop.add(kbRim);

    const screenPivot = new THREE.Group();
    screenPivot.position.set(0, 0.01, 0.20);
    screenPivot.rotation.x = -0.42;
    laptop.add(screenPivot);

    const screenPanel = new THREE.Mesh(createRoundedBoxGeo(0.62, 0.40, 0.02, 0.01, 2), mats.holoGlass);
    screenPanel.position.set(0, 0.20, 0);
    screenPivot.add(screenPanel);

    const screenBorder = new THREE.Mesh(new THREE.BoxGeometry(0.63, 0.41, 0.01), mats.energyGlow);
    screenBorder.position.set(0, 0.20, 0);
    screenPivot.add(screenBorder);

    const laptopLogo = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.026, 24), mats.emblemMat);
    laptopLogo.rotation.x = Math.PI / 2;
    laptopLogo.position.set(0, 0.20, 0.005);
    screenPivot.add(laptopLogo);

    robot.root.add(laptop);

    const book = robot.bookProp;
    book.position.set(0, 0.85, 0.56);
    book.rotation.x = 0.45;
    book.visible = false;

    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.40, 16), mats.energyGlow);
    book.add(spine);

    for (const side of [-1, 1]) {
      const pagePivot = new THREE.Group();
      pagePivot.rotation.y = -side * 0.36;
      const page = new THREE.Mesh(createRoundedBoxGeo(0.32, 0.39, 0.018, 0.008, 2), mats.holoGlass);
      page.position.set(side * 0.165, 0, 0);
      pagePivot.add(page);

      const pageEdge = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.40, 0.01), mats.energyGlow);
      pageEdge.position.set(side * 0.165, 0, 0);
      pagePivot.add(pageEdge);

      const pageLogo = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.024, 24), mats.emblemMat);
      pageLogo.rotation.x = Math.PI / 2;
      pageLogo.position.set(side * 0.165, 0, 0.004);
      pagePivot.add(pageLogo);

      book.add(pagePivot);
    }
    robot.root.add(book);

    const hoverGroup = robot.hoverRingsProp;
    hoverGroup.position.set(0, 0.12, 0);
    hoverGroup.visible = false;

    const hRadii = [0.55, 0.38, 0.22];
    const hHeights = [0.22, 0.11, 0.02];
    for (let i = 0; i < 3; i++) {
      const hRing = new THREE.Mesh(new THREE.TorusGeometry(hRadii[i], 0.018 - i * 0.003, 14, 48), mats.energyGlow);
      hRing.rotation.x = Math.PI / 2;
      hRing.position.y = hHeights[i];
      hoverGroup.add(hRing);
    }
    robot.root.add(hoverGroup);
  }

  buildHologramProps();

  // ==========================================================================
  // 5. POSE, HAND GESTURE & ANIMATION ENGINE
  // ==========================================================================
  function applyHandGesture(fingers, gesture) {
    if (typeof gesture === 'number') {
      for (const f of fingers) {
        if (f.isThumb) {
          f.root.rotation.x = gesture * 0.45;
          f.root.rotation.z = f.fanZ + f.side * gesture * 0.25;
          f.tip.rotation.x = gesture * 0.4;
        } else {
          f.root.rotation.x = gesture * 0.65;
          f.root.rotation.z = f.fanZ * (1 - Math.min(1, gesture * 0.7));
          f.tip.rotation.x = gesture * 0.75;
        }
      }
      return;
    }

    for (const f of fingers) {
      if (gesture === 'open') {
        f.root.rotation.x = 0.0;
        f.root.rotation.z = f.fanZ * 1.35;
        f.tip.rotation.x = 0.0;
      } else if (gesture === 'fist') {
        if (f.isThumb) {
          f.root.rotation.x = 0.85;
          f.root.rotation.z = f.fanZ + f.side * 0.48;
          f.tip.rotation.x = 0.75;
        } else {
          f.root.rotation.x = 1.45;
          f.root.rotation.z = 0;
          f.tip.rotation.x = 1.45;
        }
      } else if (gesture === 'peace') {
        if (!f.isThumb && (f.fingerIndex === 0 || f.fingerIndex === 1)) {
          f.root.rotation.x = 0.0;
          f.root.rotation.z = f.side * (f.fingerIndex === 0 ? -0.22 : 0.18);
          f.tip.rotation.x = 0.0;
        } else if (f.isThumb) {
          f.root.rotation.x = 0.85;
          f.root.rotation.z = f.fanZ + f.side * 0.5;
          f.tip.rotation.x = 0.7;
        } else {
          f.root.rotation.x = 1.45;
          f.root.rotation.z = 0;
          f.tip.rotation.x = 1.45;
        }
      } else if (gesture === 'point') {
        if (!f.isThumb && f.fingerIndex === 0) {
          f.root.rotation.x = 0.0;
          f.root.rotation.z = 0.0;
          f.tip.rotation.x = 0.0;
        } else if (f.isThumb) {
          f.root.rotation.x = 0.75;
          f.root.rotation.z = f.fanZ + f.side * 0.42;
          f.tip.rotation.x = 0.65;
        } else {
          f.root.rotation.x = 1.45;
          f.root.rotation.z = 0;
          f.tip.rotation.x = 1.45;
        }
      } else if (gesture === 'thumb') {
        if (f.isThumb) {
          f.root.rotation.x = -0.15;
          f.root.rotation.z = -f.side * 1.15;
          f.tip.rotation.x = 0.0;
        } else {
          f.root.rotation.x = 1.48;
          f.root.rotation.z = 0;
          f.tip.rotation.x = 1.48;
        }
      }
    }
  }

  function resetRigNeutral() {
    robot.pelvis.position.set(0, PELVIS_REST_Y, 0);
    robot.pelvis.rotation.set(0, 0, 0);
    robot.torso.rotation.set(0, 0, 0);
    robot.head.rotation.set(0, 0, 0);

    robot.leftShoulder.rotation.set(0, 0, -0.22);
    robot.leftElbow.rotation.set(0, 0, 0);
    robot.leftWrist.rotation.set(0, 0, 0);

    robot.rightShoulder.rotation.set(0, 0, 0.22);
    robot.rightElbow.rotation.set(0, 0, 0);
    robot.rightWrist.rotation.set(0, 0, 0);

    robot.leftHip.rotation.set(0, 0, 0);
    robot.leftKnee.rotation.set(0, 0, 0);
    robot.leftAnkle.rotation.set(0, 0, 0);

    robot.rightHip.rotation.set(0, 0, 0);
    robot.rightKnee.rotation.set(0, 0, 0);
    robot.rightAnkle.rotation.set(0, 0, 0);

    robot.laptopProp.visible = false;
    robot.bookProp.visible = false;
    robot.hoverRingsProp.visible = false;
  }

  function updateRobotAnimation(t, dt) {
    resetRigNeutral();

    const spd = state.speed;
    const time = t * spd;
    let defaultLeftHand = 0.45;
    let defaultRightHand = 0.45;

    if (state.rainbowMode) {
      const hue = (t * 0.18) % 1.0;
      const cGlow = new THREE.Color().setHSL(hue, 0.95, 0.58);
      const cTrim = new THREE.Color().setHSL((hue + 0.08) % 1.0, 0.88, 0.52);
      const hexGlow = '#' + cGlow.getHexString();
      const hexTrim = '#' + cTrim.getHexString();

      state.ledBaseColor = hexGlow;
      mats.energyGlow.color.copy(cGlow);
      mats.energyGlow.emissive.copy(cGlow);
      mats.haloAura.color.copy(cGlow);
      mats.holoGlass.color.copy(cGlow);
      mats.goldTrim.color.copy(cTrim);

      if (Math.floor(t * 60) % 4 === 0) {
        updateEmblemAndWingTextures(hexGlow, hexTrim);
      }
    }

    const corePulse = typeof state.glowIntensity === 'number'
      ? state.glowIntensity
      : (state.ultronMode ? 2.4 + Math.sin(t * 14.0) * 0.25 : 1.2 + Math.sin(t * 5.0) * 0.25);
    mats.energyGlow.emissiveIntensity = corePulse;

    robot.haloGroup.position.y = headCenterY + 0.68 + Math.sin(t * 3.2) * 0.035;
    robot.haloGroup.rotation.z = -0.09 + Math.cos(t * 2.4) * 0.05;
    robot.haloGroup.rotation.x = 0.18 + Math.sin(t * 2.0) * 0.04;
    robot.haloGroup.visible = state.showHalo;
    robot.leftWing.visible = state.showWings;
    robot.rightWing.visible = state.showWings;

    robot.questionBadge.visible = (state.emotion === 'thinking' && !state.customEyeVar);
    robot.exclaimBadge.visible = ((state.emotion === 'surprised' || state.boopReaction > 0) && !state.customEyeVar);
    if (robot.questionBadge.visible) {
      robot.questionBadge.position.y = headCenterY + 0.56 + Math.sin(t * 4.5) * 0.05;
    }
    if (robot.exclaimBadge.visible) {
      robot.exclaimBadge.position.y = headCenterY + 0.58 + Math.abs(Math.sin(t * 8)) * 0.06;
    }

    const currentAct = state.action;

    if (currentAct === 'wave') {
      const bounce = Math.sin(time * 3.6);
      robot.pelvis.position.y = PELVIS_REST_Y + Math.abs(bounce) * 0.035;
      robot.pelvis.rotation.z = -0.07;
      robot.pelvis.rotation.y = -0.14;
      robot.torso.rotation.z = 0.08;
      robot.torso.rotation.y = 0.14;

      robot.head.rotation.z = -0.15 + Math.sin(time * 3.6) * 0.045;
      robot.head.rotation.y = 0.05;

      robot.leftShoulder.rotation.z = -1.12 + Math.sin(time * 7.2) * 0.15;
      robot.leftShoulder.rotation.x = -0.58;
      robot.leftElbow.rotation.x = -0.92;
      robot.leftElbow.rotation.z = -0.32 + Math.sin(time * 7.2) * 0.22;
      robot.leftWrist.rotation.y = 0.36;

      robot.rightShoulder.rotation.z = 0.28 + Math.sin(time * 3.6) * 0.04;
      robot.rightShoulder.rotation.x = 0.16;
      robot.rightElbow.rotation.x = -0.36;
      robot.rightWrist.rotation.y = -0.45;

      robot.leftHip.rotation.z = -0.12;
      robot.leftHip.rotation.x = -0.12;
      robot.leftKnee.rotation.x = 0.22;
      robot.leftAnkle.rotation.x = -0.10;

      robot.rightHip.rotation.z = 0.14;
      robot.rightHip.rotation.x = 0.15;
      robot.rightKnee.rotation.x = 0.25;
      robot.rightAnkle.rotation.x = -0.28;

      defaultLeftHand = 'open';
      defaultRightHand = 0.55;

    } else if (currentAct === 'walk') {
      const phase = time * 4.6;
      const stride = Math.sin(phase);
      const bounce = Math.abs(Math.cos(phase));

      robot.pelvis.position.y = PELVIS_REST_Y + bounce * 0.065;
      robot.pelvis.rotation.y = stride * 0.16;
      robot.pelvis.rotation.z = Math.cos(phase) * 0.045;

      robot.torso.rotation.x = 0.05;
      robot.torso.rotation.y = -stride * 0.18;
      robot.head.rotation.z = Math.sin(phase) * 0.05;

      robot.leftHip.rotation.x = stride * 0.54;
      robot.leftKnee.rotation.x = Math.max(0, -stride * 0.58);
      robot.leftAnkle.rotation.x = -stride * 0.22;

      robot.rightHip.rotation.x = -stride * 0.54;
      robot.rightKnee.rotation.x = Math.max(0, stride * 0.58);
      robot.rightAnkle.rotation.x = stride * 0.22;

      robot.leftShoulder.rotation.z = -0.24;
      robot.leftShoulder.rotation.x = -stride * 0.48;
      robot.leftElbow.rotation.x = -0.35 - Math.max(0, stride) * 0.25;

      robot.rightShoulder.rotation.z = 0.24;
      robot.rightShoulder.rotation.x = stride * 0.48;
      robot.rightElbow.rotation.x = -0.35 - Math.max(0, -stride) * 0.25;

      defaultLeftHand = 0.45;
      defaultRightHand = 0.45;

    } else if (currentAct === 'run') {
      const phase = time * 8.8;
      const stride = Math.sin(phase);
      const flight = Math.abs(Math.cos(phase));

      robot.pelvis.position.y = PELVIS_REST_Y + flight * 0.15;
      robot.pelvis.rotation.x = 0.22;
      robot.pelvis.rotation.y = stride * 0.26;
      robot.torso.rotation.x = 0.14;
      robot.torso.rotation.y = -stride * 0.28;
      robot.head.rotation.x = -0.24;
      robot.head.rotation.z = -stride * 0.08;

      robot.leftHip.rotation.x = stride * 0.92;
      robot.leftKnee.rotation.x = Math.max(0.15, -stride * 1.18);
      robot.rightHip.rotation.x = -stride * 0.92;
      robot.rightKnee.rotation.x = Math.max(0.15, stride * 1.18);

      robot.leftShoulder.rotation.z = -0.28;
      robot.leftShoulder.rotation.x = -stride * 0.95;
      robot.leftElbow.rotation.x = -0.95;

      robot.rightShoulder.rotation.z = 0.28;
      robot.rightShoulder.rotation.x = stride * 0.95;
      robot.rightElbow.rotation.x = -0.95;

      defaultLeftHand = 'fist';
      defaultRightHand = 'fist';

    } else if (currentAct === 'sit') {
      const breath = Math.sin(time * 2.2);
      robot.pelvis.position.y = 0.30;
      robot.pelvis.rotation.x = -0.12;
      robot.torso.rotation.x = 0.14 + breath * 0.02;
      robot.head.rotation.z = -0.08 + Math.sin(time * 1.5) * 0.04;
      robot.head.rotation.x = 0.06;

      robot.leftHip.rotation.x = -1.42;
      robot.leftHip.rotation.z = -0.45;
      robot.leftHip.rotation.y = -0.25;
      robot.leftKnee.rotation.x = 0.28;
      robot.leftAnkle.rotation.x = 0.25;

      robot.rightHip.rotation.x = -1.42;
      robot.rightHip.rotation.z = 0.45;
      robot.rightHip.rotation.y = 0.25;
      robot.rightKnee.rotation.x = 0.28;
      robot.rightAnkle.rotation.x = 0.25;

      robot.leftShoulder.rotation.x = -0.55;
      robot.leftShoulder.rotation.z = -0.15;
      robot.leftElbow.rotation.x = -0.75;
      robot.leftElbow.rotation.z = 0.35;

      robot.rightShoulder.rotation.x = -0.55;
      robot.rightShoulder.rotation.z = 0.15;
      robot.rightElbow.rotation.x = -0.75;
      robot.rightElbow.rotation.z = -0.35;

      defaultLeftHand = 0.5;
      defaultRightHand = 0.5;

    } else if (currentAct === 'point') {
      const bob = Math.sin(time * 3.0);
      robot.pelvis.position.y = PELVIS_REST_Y + bob * 0.025;
      robot.pelvis.rotation.y = -0.15;
      robot.torso.rotation.y = 0.18;
      robot.torso.rotation.z = 0.05;
      robot.head.rotation.y = 0.15;
      robot.head.rotation.z = -0.08;

      robot.leftShoulder.rotation.z = -0.85;
      robot.leftShoulder.rotation.x = -0.95 + bob * 0.04;
      robot.leftElbow.rotation.x = -0.25;
      robot.leftWrist.rotation.y = 0.25;

      robot.rightShoulder.rotation.z = 0.25;
      robot.rightShoulder.rotation.x = 0.12;
      robot.rightElbow.rotation.x = -0.35;

      robot.leftHip.rotation.z = -0.10;
      robot.rightHip.rotation.z = 0.10;

      defaultLeftHand = 'point';
      defaultRightHand = 0.55;

    } else if (currentAct === 'thumbsup') {
      const bob = Math.sin(time * 3.2);
      robot.pelvis.position.y = PELVIS_REST_Y + Math.abs(bob) * 0.03;
      robot.pelvis.rotation.z = 0.05;
      robot.torso.rotation.z = -0.06;
      robot.torso.rotation.y = -0.12;
      robot.head.rotation.z = 0.12 + bob * 0.03;

      robot.rightShoulder.rotation.x = -0.88;
      robot.rightShoulder.rotation.z = 0.35;
      robot.rightElbow.rotation.x = -0.92;
      robot.rightElbow.rotation.y = -0.35;
      robot.rightWrist.rotation.z = 0.45;
      robot.rightWrist.rotation.y = -0.85;

      robot.leftShoulder.rotation.z = -0.24;
      robot.leftShoulder.rotation.x = 0.10;
      robot.leftElbow.rotation.x = -0.28;

      robot.leftHip.rotation.z = -0.10;
      robot.rightHip.rotation.z = 0.10;

      defaultLeftHand = 0.5;
      defaultRightHand = 'thumb';

    } else if (currentAct === 'jump') {
      const hop = Math.abs(Math.sin(time * 4.2));
      robot.pelvis.position.y = PELVIS_REST_Y + 0.22 + hop * 0.45;
      robot.pelvis.rotation.z = -0.08;
      robot.torso.rotation.z = 0.10;
      robot.torso.rotation.x = -0.08;
      robot.head.rotation.z = -0.16;
      robot.head.rotation.x = -0.10;

      robot.leftShoulder.rotation.z = -1.35 - hop * 0.2;
      robot.leftShoulder.rotation.x = -0.55;
      robot.leftElbow.rotation.x = -0.45;

      robot.rightShoulder.rotation.z = 0.55;
      robot.rightShoulder.rotation.x = -0.35;
      robot.rightElbow.rotation.x = -0.75;

      robot.leftHip.rotation.x = -0.85;
      robot.leftKnee.rotation.x = 1.35;
      robot.leftAnkle.rotation.x = -0.35;

      robot.rightHip.rotation.x = -0.15;
      robot.rightKnee.rotation.x = 0.30;
      robot.rightAnkle.rotation.x = 0.35;

      defaultLeftHand = 'open';
      defaultRightHand = 0.4;

    } else if (currentAct === 'hover') {
      const floatY = Math.sin(time * 2.8) * 0.12;
      robot.pelvis.position.y = PELVIS_REST_Y + 0.48 + floatY;
      robot.pelvis.rotation.y = -0.12;
      robot.torso.rotation.x = -0.08;
      robot.torso.rotation.z = Math.sin(time * 1.8) * 0.05;
      robot.head.rotation.z = -0.08;

      robot.leftShoulder.rotation.z = -0.58 - Math.sin(time * 2.8) * 0.08;
      robot.leftShoulder.rotation.x = 0.15;
      robot.leftElbow.rotation.x = -0.30;

      robot.rightShoulder.rotation.z = 0.58 + Math.sin(time * 2.8) * 0.08;
      robot.rightShoulder.rotation.x = 0.15;
      robot.rightElbow.rotation.x = -0.30;

      robot.leftHip.rotation.x = -0.65;
      robot.leftKnee.rotation.x = 1.05;
      robot.leftAnkle.rotation.x = 0.25;

      robot.rightHip.rotation.x = 0.12;
      robot.rightKnee.rotation.x = 0.22;
      robot.rightAnkle.rotation.x = 0.35;

      robot.hoverRingsProp.visible = true;
      robot.hoverRingsProp.children.forEach((ring, i) => {
        const s = 1 + Math.sin(time * 5 - i * 0.9) * 0.10;
        ring.scale.set(s, s, 1);
        ring.position.y = 0.24 - i * 0.10 + Math.cos(time * 4 + i) * 0.02;
      });

      defaultLeftHand = 'open';
      defaultRightHand = 'open';

    } else if (currentAct === 'type') {
      robot.pelvis.position.y = 0.36;
      robot.pelvis.rotation.x = -0.08;
      robot.torso.rotation.x = 0.18;
      robot.head.rotation.x = 0.22;
      robot.head.rotation.z = Math.sin(time * 2.5) * 0.04;

      robot.leftHip.rotation.x = -1.25;
      robot.leftHip.rotation.z = -0.35;
      robot.leftKnee.rotation.x = 1.15;
      robot.leftAnkle.rotation.x = -0.30;

      robot.rightHip.rotation.x = -1.25;
      robot.rightHip.rotation.z = 0.35;
      robot.rightKnee.rotation.x = 1.15;
      robot.rightAnkle.rotation.x = -0.30;

      const typeL = Math.sin(time * 18) * 0.09;
      const typeR = Math.cos(time * 18) * 0.09;

      robot.leftShoulder.rotation.x = -0.78;
      robot.leftShoulder.rotation.z = -0.12;
      robot.leftElbow.rotation.x = -0.82 + typeL;
      robot.leftElbow.rotation.z = 0.32;
      robot.leftWrist.rotation.x = 0.35;

      robot.rightShoulder.rotation.x = -0.78;
      robot.rightShoulder.rotation.z = 0.12;
      robot.rightElbow.rotation.x = -0.82 + typeR;
      robot.rightElbow.rotation.z = -0.32;
      robot.rightWrist.rotation.x = 0.35;

      robot.laptopProp.visible = true;
      robot.laptopProp.position.set(0, 0.72 + Math.sin(time * 3) * 0.015, 0.62);

      defaultLeftHand = 0.35;
      defaultRightHand = 0.35;

    } else if (currentAct === 'read') {
      robot.pelvis.position.y = 0.32;
      robot.pelvis.rotation.x = -0.10;
      robot.torso.rotation.x = 0.15;
      robot.head.rotation.x = 0.26;
      robot.head.rotation.y = Math.sin(time * 1.6) * 0.10;

      robot.leftHip.rotation.x = -1.35;
      robot.leftHip.rotation.z = -0.32;
      robot.leftKnee.rotation.x = 0.65;

      robot.rightHip.rotation.x = -1.35;
      robot.rightHip.rotation.z = 0.32;
      robot.rightKnee.rotation.x = 0.65;

      robot.leftShoulder.rotation.x = -0.72;
      robot.leftShoulder.rotation.z = -0.18;
      robot.leftElbow.rotation.x = -0.85;
      robot.leftElbow.rotation.z = 0.30;

      robot.rightShoulder.rotation.x = -0.72;
      robot.rightShoulder.rotation.z = 0.18;
      robot.rightElbow.rotation.x = -0.85;
      robot.rightElbow.rotation.z = -0.30;

      robot.bookProp.visible = true;
      robot.bookProp.position.set(0, 0.84 + Math.sin(time * 2.4) * 0.015, 0.56);

      defaultLeftHand = 0.45;
      defaultRightHand = 0.45;

    } else if (currentAct === 'sleep') {
      const slowBreath = Math.sin(time * 1.5);
      robot.pelvis.position.set(0.25, 0.34 + slowBreath * 0.012, 0);
      robot.pelvis.rotation.z = Math.PI * 0.47;
      robot.pelvis.rotation.y = 0.25;

      robot.torso.rotation.z = 0.08 + slowBreath * 0.02;
      robot.torso.rotation.x = 0.15;
      robot.head.rotation.x = 0.18;
      robot.head.rotation.z = -0.12;

      robot.leftShoulder.rotation.x = -0.95;
      robot.leftShoulder.rotation.z = -0.25;
      robot.leftElbow.rotation.x = -1.25;
      robot.leftElbow.rotation.z = 0.45;

      robot.rightShoulder.rotation.x = -0.85;
      robot.rightShoulder.rotation.z = 0.20;
      robot.rightElbow.rotation.x = -1.15;
      robot.rightElbow.rotation.z = -0.35;

      robot.leftHip.rotation.x = -0.55;
      robot.leftKnee.rotation.x = 0.85;
      robot.rightHip.rotation.x = -0.40;
      robot.rightKnee.rotation.x = 0.70;

      defaultLeftHand = 0.65;
      defaultRightHand = 0.65;

    } else if (currentAct === 'stretch') {
      const stretchWave = Math.sin(time * 2.2);
      robot.pelvis.position.y = PELVIS_REST_Y + Math.max(0, stretchWave) * 0.04;
      robot.torso.rotation.x = -0.16 - stretchWave * 0.05;
      robot.head.rotation.x = -0.14 - stretchWave * 0.04;
      robot.head.rotation.z = Math.sin(time * 1.1) * 0.06;

      robot.leftShoulder.rotation.z = -2.45 - stretchWave * 0.08;
      robot.leftShoulder.rotation.x = -0.15;
      robot.leftElbow.rotation.x = -0.25;

      robot.rightShoulder.rotation.z = 2.45 + stretchWave * 0.08;
      robot.rightShoulder.rotation.x = -0.15;
      robot.rightElbow.rotation.x = -0.25;

      robot.leftHip.rotation.z = -0.09;
      robot.leftAnkle.rotation.x = 0.12;
      robot.rightHip.rotation.z = 0.09;
      robot.rightAnkle.rotation.x = 0.12;

      defaultLeftHand = 'open';
      defaultRightHand = 'open';

    } else if (currentAct === 'idle') {
      const b = Math.sin(time * 2.4);
      robot.pelvis.position.y = PELVIS_REST_Y + b * 0.025;
      robot.torso.rotation.x = b * 0.02;
      robot.head.rotation.z = Math.sin(time * 1.2) * 0.03;

      robot.leftShoulder.rotation.z = -0.26 - b * 0.03;
      robot.leftElbow.rotation.x = -0.22;
      robot.rightShoulder.rotation.z = 0.26 + b * 0.03;
      robot.rightElbow.rotation.x = -0.22;

      robot.leftHip.rotation.z = -0.06;
      robot.rightHip.rotation.z = 0.06;
      defaultLeftHand = 0.35;
      defaultRightHand = 0.35;

    } else if (currentAct === 'dance') {
      const beat = time * 6.0;
      const sway = Math.sin(beat);
      const hop = Math.abs(Math.cos(beat * 2));

      robot.pelvis.position.y = PELVIS_REST_Y - 0.05 + hop * 0.10;
      robot.pelvis.position.x = sway * 0.14;
      robot.pelvis.rotation.z = sway * 0.14;
      robot.pelvis.rotation.y = Math.cos(beat) * 0.25;

      robot.torso.rotation.z = -sway * 0.16;
      robot.head.rotation.z = sway * 0.20;

      robot.leftShoulder.rotation.z = -1.1 + Math.sin(beat) * 0.75;
      robot.leftElbow.rotation.x = -0.7 + Math.cos(beat * 2) * 0.4;
      robot.rightShoulder.rotation.z = 1.1 + Math.sin(beat) * 0.75;
      robot.rightElbow.rotation.x = -0.7 - Math.cos(beat * 2) * 0.4;

      robot.leftHip.rotation.x = -0.25 + Math.max(0, sway) * 0.35;
      robot.leftKnee.rotation.x = 0.45;
      robot.rightHip.rotation.x = -0.25 + Math.max(0, -sway) * 0.35;
      robot.rightKnee.rotation.x = 0.45;

      defaultLeftHand = 'peace';
      defaultRightHand = 'peace';

    } else if (currentAct === 'celebrate') {
      const hop = Math.abs(Math.sin(time * 7.5));
      robot.pelvis.position.y = PELVIS_REST_Y + hop * 0.22;
      robot.pelvis.rotation.y = Math.sin(time * 3.75) * 0.35;
      robot.head.rotation.x = -0.18;
      robot.head.rotation.z = Math.sin(time * 7.5) * 0.15;

      robot.leftShoulder.rotation.z = -2.25 - hop * 0.25;
      robot.rightShoulder.rotation.z = 2.25 + hop * 0.25;
      robot.leftHip.rotation.z = -0.22 * hop;
      robot.rightHip.rotation.z = 0.22 * hop;

      defaultLeftHand = 'peace';
      defaultRightHand = 'peace';

    } else if (currentAct === 'kungfu') {
      const kPhase = (time * 3.4) % (Math.PI * 2);
      const strikeL = Math.max(0, Math.sin(kPhase));
      const strikeR = Math.max(0, Math.sin(kPhase + Math.PI));

      robot.pelvis.position.y = PELVIS_REST_Y - 0.12;
      robot.pelvis.rotation.y = (strikeR - strikeL) * 0.45;
      robot.torso.rotation.x = 0.12;
      robot.torso.rotation.y = (strikeR - strikeL) * 0.55;
      robot.head.rotation.y = -(strikeR - strikeL) * 0.45;

      robot.leftHip.rotation.x = -0.35;
      robot.leftKnee.rotation.x = 0.65;
      robot.rightHip.rotation.x = 0.25;
      robot.rightKnee.rotation.x = 0.35;

      robot.leftShoulder.rotation.x = -1.45 * strikeL - 0.35;
      robot.leftElbow.rotation.x = -1.1 * (1 - strikeL);
      robot.leftWrist.rotation.x = -0.6 * strikeL;

      robot.rightShoulder.rotation.x = -1.45 * strikeR - 0.35;
      robot.rightElbow.rotation.x = -1.1 * (1 - strikeR);
      robot.rightWrist.rotation.x = -0.6 * strikeR;

      defaultLeftHand = 'open';
      defaultRightHand = 'open';

    } else if (currentAct === 'hold_hands') {
      const b = Math.sin(time * 2.4);
      robot.pelvis.position.y = PELVIS_REST_Y + b * 0.025;
      robot.torso.rotation.x = b * 0.02;
      robot.head.rotation.y = -0.14;
      robot.head.rotation.z = 0.04;

      // Left arm extended slightly inward/forward to clasp Girl's right hand when on her right
      robot.leftShoulder.rotation.z = -0.52;
      robot.leftShoulder.rotation.x = -0.22;
      robot.leftElbow.rotation.x = -0.28;

      robot.rightShoulder.rotation.z = 0.26 + b * 0.03;
      robot.rightElbow.rotation.x = -0.22;

      robot.leftHip.rotation.z = -0.06;
      robot.rightHip.rotation.z = 0.06;
      defaultLeftHand = 'open';
      defaultRightHand = 0.35;

    } else if (currentAct === 'ride') {
      const vib = Math.sin(time * 26.0) * 0.012;
      robot.pelvis.position.y = PELVIS_REST_Y - 0.32 + vib;
      robot.torso.rotation.x = 0.24 + Math.sin(time * 5.0) * 0.02;
      robot.head.rotation.x = -0.14;
      robot.head.rotation.y = Math.sin(time * 1.4) * 0.06;

      // Both arms reaching forward to grip Platina 100 handlebars
      robot.leftShoulder.rotation.x = -1.04;
      robot.leftShoulder.rotation.z = -0.14;
      robot.leftElbow.rotation.x = -0.52;
      robot.rightShoulder.rotation.x = -1.04;
      robot.rightShoulder.rotation.z = 0.14;
      robot.rightElbow.rotation.x = -0.52;

      // Seated legs straddling the bike seat
      robot.leftHip.rotation.x = -1.02;
      robot.leftHip.rotation.z = -0.20;
      robot.leftKnee.rotation.x = 1.18;
      robot.rightHip.rotation.x = -1.02;
      robot.rightHip.rotation.z = 0.20;
      robot.rightKnee.rotation.x = 1.18;
      defaultLeftHand = 'fist';
      defaultRightHand = 'fist';

    } else if (currentAct === 'slam_windup') {
      robot.pelvis.position.y = PELVIS_REST_Y + 0.14 + Math.sin(time * 8.0) * 0.02;
      robot.torso.rotation.x = -0.18;
      robot.torso.rotation.y = -0.32;
      robot.head.rotation.x = 0.14;
      robot.head.rotation.y = 0.24;

      robot.rightShoulder.rotation.x = -2.15;
      robot.rightShoulder.rotation.z = 0.38;
      robot.rightElbow.rotation.x = -0.85;

      robot.leftShoulder.rotation.x = -0.75;
      robot.leftShoulder.rotation.z = -0.45;
      robot.leftElbow.rotation.x = -0.65;

      robot.leftHip.rotation.x = -0.45;
      robot.leftKnee.rotation.x = 0.85;
      robot.rightHip.rotation.x = 0.35;
      robot.rightKnee.rotation.x = 0.55;
      defaultLeftHand = 'open';
      defaultRightHand = 'fist';

    } else if (currentAct === 'slam') {
      // Hero three-point palm strike onto sand
      robot.pelvis.position.y = PELVIS_REST_Y - 0.52;
      robot.torso.rotation.x = 0.52;
      robot.torso.rotation.y = 0.24;
      robot.head.rotation.x = -0.34;
      robot.head.rotation.y = -0.18;

      robot.rightShoulder.rotation.x = -1.18;
      robot.rightShoulder.rotation.z = 0.16;
      robot.rightElbow.rotation.x = -0.14;
      robot.rightWrist.rotation.x = 0.85;

      robot.leftShoulder.rotation.x = 0.58;
      robot.leftShoulder.rotation.z = -0.54;
      robot.leftElbow.rotation.x = -0.35;

      robot.leftHip.rotation.x = -1.15;
      robot.leftKnee.rotation.x = 1.65;
      robot.leftAnkle.rotation.x = -0.45;

      robot.rightHip.rotation.x = 0.62;
      robot.rightKnee.rotation.x = 0.78;
      robot.rightAnkle.rotation.x = -0.25;
      defaultLeftHand = 'open';
      defaultRightHand = 'open';

    } else if (currentAct === 'present_bouquet') {
      const b = Math.sin(time * 2.2);
      robot.pelvis.position.y = PELVIS_REST_Y + b * 0.02;
      robot.torso.rotation.x = 0.05;
      robot.head.rotation.z = 0.07 + Math.sin(time * 1.4) * 0.025;
      robot.head.rotation.x = 0.04;

      // Both hands gently holding bouquet forward toward Girl
      robot.rightShoulder.rotation.x = -0.78;
      robot.rightShoulder.rotation.z = 0.18;
      robot.rightElbow.rotation.x = -0.72;
      robot.rightWrist.rotation.y = 0.15;

      robot.leftShoulder.rotation.x = -0.52;
      robot.leftShoulder.rotation.z = -0.24;
      robot.leftElbow.rotation.x = -0.55;

      robot.leftHip.rotation.z = -0.05;
      robot.rightHip.rotation.z = 0.05;
      defaultLeftHand = 0.65;
      defaultRightHand = 0.85;
    }

    if (state.emotion === 'thinking' && !['type', 'read', 'sleep'].includes(currentAct)) {
      robot.leftShoulder.rotation.x = -1.05;
      robot.leftShoulder.rotation.z = -0.12;
      robot.leftElbow.rotation.x = -1.28;
      robot.leftElbow.rotation.z = 0.52;
      robot.leftWrist.rotation.y = -0.45;
      defaultLeftHand = 'point';
    }

    const jumpElapsed = t - state.jumpTriggerTime;
    if (jumpElapsed >= 0 && jumpElapsed < 0.65) {
      const jp = jumpElapsed / 0.65;
      robot.pelvis.position.y += Math.sin(jp * Math.PI) * 0.95;
    }

    const lGesture = state.leftHandOverride !== 'auto' ? state.leftHandOverride : defaultLeftHand;
    const rGesture = state.rightHandOverride !== 'auto' ? state.rightHandOverride : defaultRightHand;
    applyHandGesture(robot.leftFingers, lGesture);
    applyHandGesture(robot.rightFingers, rGesture);

    if (state.eyeTracking && currentAct !== 'sleep') {
      robot.head.rotation.y += state.lookTarget.x * 0.36;
      robot.head.rotation.x += -state.lookTarget.y * 0.22;
    }

    if (state.boopReaction > 0) {
      state.boopReaction = Math.max(0, state.boopReaction - dt * 2.5);
      const recoil = Math.sin(state.boopReaction * Math.PI);
      robot.head.rotation.x -= recoil * 0.35;
      robot.torso.rotation.x -= recoil * 0.15;
    }

    let finAngle = 0.24;
    if (state.emotion === 'sad' || state.emotion === 'sleepy' || currentAct === 'sleep') {
      finAngle = 0.56;
    } else if (state.emotion === 'surprised' || state.emotion === 'excited') {
      finAngle = 0.08;
    }
    const finWiggle = Math.sin(t * 12) * (state.emotion === 'excited' || state.boopReaction > 0 ? 0.12 : 0.025);
    robot.leftEarFin.rotation.z = finAngle + finWiggle;
    robot.rightEarFin.rotation.z = -finAngle - finWiggle;

    const wingSpeed = ['run', 'jump', 'hover', 'dance'].includes(currentAct) ? 7.5 : 2.8;
    const wingFlap = Math.sin(t * wingSpeed) * 0.12;
    robot.leftWing.rotation.y = -0.15 + wingFlap;
    robot.leftWing.rotation.z = -0.06 + Math.cos(t * wingSpeed) * 0.05;
    robot.rightWing.rotation.y = 0.15 - wingFlap;
    robot.rightWing.rotation.z = 0.06 - Math.cos(t * wingSpeed) * 0.05;
  }

  // ==========================================================================
  // 6. PALETTE, THEME, ACTION, EMOTION & UPDATE API
  // ==========================================================================
  function applyMultiColorPalette({ armor, trim, glow, blush, joint } = {}) {
    if (armor) {
      state.armorColor = armor;
      mats.pearlArmor.color.set(armor);
    }
    if (trim) {
      state.trimColor = trim;
      mats.goldTrim.color.set(trim);
    }
    if (glow) {
      state.ledBaseColor = glow;
      mats.energyGlow.color.set(glow);
      mats.energyGlow.emissive.set(glow);
      mats.haloAura.color.set(glow);
      mats.holoGlass.color.set(glow);
    }
    if (blush) {
      state.blushColor = blush;
    }
    if (joint) {
      state.jointColor = joint;
      mats.darkChassis.color.set(joint);
    }
    updateEmblemAndWingTextures(state.ledBaseColor, state.trimColor);
  }

  function setEmotion(emotionName) {
    state.emotion = emotionName;
    state.customEyeVar = null;
    state.customMouthVar = null;

    if (emotionName === 'love') {
      mats.energyGlow.color.set('#ff4fd8');
      mats.energyGlow.emissive.set('#ff4fd8');
    } else {
      mats.energyGlow.color.set(state.ledBaseColor);
      mats.energyGlow.emissive.set(state.ledBaseColor);
    }
  }

  function setAction(actionName) {
    state.action = actionName;
    if (actionName === 'sleep') {
      setEmotion('sleepy');
    }
  }

  function setTheme(themeKey) {
    state.activeThemeKey = themeKey;
    if (themeKey === 'rainbow') {
      state.rainbowMode = true;
    } else {
      state.rainbowMode = false;
      const preset = COLOR_THEMES[themeKey] || COLOR_THEMES.solar;
      applyMultiColorPalette(preset);
    }
  }

  let prevTime = null;

  function update(t = 0, dt) {
    const safeT = typeof t === 'number' && Number.isFinite(t) ? t : 0;
    let rawDt = dt;
    if (typeof rawDt !== 'number' || !Number.isFinite(rawDt)) {
      rawDt = prevTime === null ? 0 : Math.max(0, safeT - prevTime);
    }
    prevTime = safeT;
    const safeDt = Math.min(0.05, Math.max(0, rawDt));

    state.lookTarget.x += (state.mouseNDC.x - state.lookTarget.x) * 0.1;
    state.lookTarget.y += (state.mouseNDC.y - state.lookTarget.y) * 0.1;

    state.blinkTimer -= safeDt;
    if (state.blinkTimer <= 0) {
      if (!state.isBlinking) {
        state.isBlinking = true;
        state.blinkTimer = 0.13;
      } else {
        state.isBlinking = false;
        state.blinkTimer = 2.6 + Math.random() * 2.8;
      }
    }

    updateVisorScreen(safeT);
    updateRobotAnimation(safeT, safeDt);
  }

  // Initialize visor texture and neutral/starting pose immediately
  updateVisorScreen(0);
  updateRobotAnimation(0, 0);

  return {
    group: robot.root,
    robot,
    mats,
    state,
    setAction,
    setEmotion,
    setTheme,
    setColors: applyMultiColorPalette,
    update
  };
}

