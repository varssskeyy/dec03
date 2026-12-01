import * as THREE from 'three';

function createFootShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(6, 5, 4, 0.65)');
  g.addColorStop(0.5, 'rgba(8, 6, 4, 0.32)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds VAREN 3D Character upgraded for Three.js r160 & low-end mobile GPUs:
 * - MeshLambertMaterial / MeshStandardMaterial (no heavy MeshPhysicalMaterial)
 * - Reduced poly counts (32x24 helmet, 14-18 radial segments on limbs & toruses)
 * - Throttled 15 FPS visor canvas updates + scaled mobile canvas sizes
 * - Radial foot contact shadow + clean opacity fade when stepping into the house doorway
 */
export function createVarenCharacter({ scene, isLowEndMobile = false }) {
  const SEG_RAD = isLowEndMobile ? 14 : 18;
  const SEG_TUBE = isLowEndMobile ? 12 : 16;

  const state = {
    action: 'crouch',
    emotion: 'surprised',
    speed: 1.0,
    eyeTracking: false,
    showHalo: true,
    showWings: true,
    wingUnfurl: 0.0,
    crouchDepth: 1.0,
    landingSquash: 0.0,
    scriptedHeadYaw: 0.0,
    scriptedHeadRoll: 0.0,
    scriptedHeadPitch: 0.0,
    armorColor: '#fcfaf5',
    trimColor: '#f59e0b',
    ledBaseColor: '#ffbe2e',
    blushColor: '#ff7b00',
    jointColor: '#181411',
    mouseNDC: { x: 0, y: 0 },
    lookTarget: { x: 0, y: 0 },
    blinkTimer: 2.4,
    isBlinking: false
  };

  const visorW = isLowEndMobile ? 512 : 768;
  const visorH = isLowEndMobile ? 384 : 576;
  const visorCanvas = document.createElement('canvas');
  visorCanvas.width = visorW;
  visorCanvas.height = visorH;
  const vCtx = visorCanvas.getContext('2d');
  const visorTexture = new THREE.CanvasTexture(visorCanvas);
  visorTexture.colorSpace = THREE.SRGBColorSpace;
  visorTexture.anisotropy = isLowEndMobile ? 2 : 4;

  const emblemCanvas = document.createElement('canvas');
  emblemCanvas.width = isLowEndMobile ? 128 : 256;
  emblemCanvas.height = isLowEndMobile ? 128 : 256;
  const eCtx = emblemCanvas.getContext('2d');
  const emblemTexture = new THREE.CanvasTexture(emblemCanvas);
  emblemTexture.colorSpace = THREE.SRGBColorSpace;

  const wingW = isLowEndMobile ? 256 : 384;
  const wingH = isLowEndMobile ? 512 : 768;
  const wingCanvasL = document.createElement('canvas');
  wingCanvasL.width = wingW;
  wingCanvasL.height = wingH;
  const wCtxL = wingCanvasL.getContext('2d');
  const wingTexL = new THREE.CanvasTexture(wingCanvasL);
  wingTexL.colorSpace = THREE.SRGBColorSpace;

  const wingCanvasR = document.createElement('canvas');
  wingCanvasR.width = wingW;
  wingCanvasR.height = wingH;
  const wCtxR = wingCanvasR.getContext('2d');
  const wingTexR = new THREE.CanvasTexture(wingCanvasR);
  wingTexR.colorSpace = THREE.SRGBColorSpace;

  function hexToRgba(hex, alpha) {
    const c = new THREE.Color(hex);
    return `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, ${alpha})`;
  }

  function drawVarenLeafLogo(ctx, cx, cy, scale, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;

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

  function drawFourPointSparkle(ctx, cx, cy, radius, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.quadraticCurveTo(0, 0, radius, 0);
    ctx.quadraticCurveTo(0, 0, 0, radius);
    ctx.quadraticCurveTo(0, 0, -radius, 0);
    ctx.quadraticCurveTo(0, 0, 0, -radius);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function updateEmblemAndWingTextures(glowHex, trimHex) {
    eCtx.save();
    eCtx.setTransform(emblemCanvas.width / 256, 0, 0, emblemCanvas.height / 256, 0, 0);
    eCtx.clearRect(0, 0, 256, 256);
    eCtx.fillStyle = '#120e0b';
    eCtx.beginPath();
    eCtx.arc(128, 128, 122, 0, Math.PI * 2);
    eCtx.fill();

    eCtx.strokeStyle = glowHex;
    eCtx.shadowColor = glowHex;
    eCtx.shadowBlur = 14;
    eCtx.lineWidth = 10;
    eCtx.beginPath();
    eCtx.arc(128, 128, 108, 0, Math.PI * 2);
    eCtx.stroke();

    drawVarenLeafLogo(eCtx, 128, 136, 1.55, glowHex);
    eCtx.restore();
    emblemTexture.needsUpdate = true;

    [
      { ctx: wCtxL, isRight: false, tex: wingTexL, canvas: wingCanvasL },
      { ctx: wCtxR, isRight: true, tex: wingTexR, canvas: wingCanvasR }
    ].forEach(({ ctx, isRight, tex, canvas }) => {
      const w = 512;
      const h = 1024;
      ctx.save();
      ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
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
      ctx.shadowBlur = 20;
      ctx.lineWidth = 14;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(442, 85);
      ctx.bezierCurveTo(335, 315, 248, 555, 68, 965);
      ctx.strokeStyle = hexToRgba('#ffffff', 0.65);
      ctx.lineWidth = 6;
      ctx.stroke();

      drawFourPointSparkle(ctx, 245, 555, 34, glowHex);
      drawFourPointSparkle(ctx, 142, 760, 27, glowHex);
      ctx.restore();

      if (isRight) {
        ctx.save();
        ctx.translate(278, 595);
        ctx.rotate(0.11);
        drawVarenLeafLogo(ctx, 0, -35, 0.64, glowHex);
        ctx.font = '700 38px sans-serif';
        ctx.fillStyle = glowHex;
        ctx.shadowColor = glowHex;
        ctx.shadowBlur = 12;
        ctx.textAlign = 'center';
        ctx.fillText('VAREN', 0, 22);
        ctx.restore();
      }

      ctx.restore();
      tex.needsUpdate = true;
    });
  }

  function drawStar(ctx, cx, cy, spikes, outerRadius, innerRadius) {
    let rot = Math.PI * 1.5;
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

  function drawVarenBlushMarks(ctx, leftEyeX, rightEyeX, y, blushColor, glowColor) {
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      const bx = leftEyeX - 58 + i * 32;
      const by = y + Math.abs(i) * 4;
      ctx.shadowColor = blushColor;
      ctx.shadowBlur = 18;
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
      ctx.shadowBlur = 18;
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
    ctx.shadowBlur = 42;
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = thickness * 1.08;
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

  let lastVisorDrawTime = -99;
  let lastVisorEmotion = '';
  let lastVisorBlink = false;

  function drawVisorScreen(t, force = false) {
    const stateChanged = state.emotion !== lastVisorEmotion || state.isBlinking !== lastVisorBlink;
    if (!force && !stateChanged && (t - lastVisorDrawTime) < 0.066) {
      return;
    }
    lastVisorDrawTime = t;
    lastVisorEmotion = state.emotion;
    lastVisorBlink = state.isBlinking;

    const w = 1024;
    const h = 768;

    vCtx.save();
    vCtx.setTransform(visorCanvas.width / w, 0, 0, visorCanvas.height / h, 0, 0);

    const bgGrad = vCtx.createRadialGradient(w * 0.5, h * 0.54, 40, w * 0.5, h * 0.5, w * 0.62);
    bgGrad.addColorStop(0, '#18110b');
    bgGrad.addColorStop(0.65, '#090605');
    bgGrad.addColorStop(1, '#030203');
    vCtx.fillStyle = bgGrad;
    vCtx.fillRect(0, 0, w, h);

    const mainColor = state.ledBaseColor;
    const blushCol = state.blushColor;

    const rimGlow = vCtx.createRadialGradient(w * 0.5, h * 0.48, w * 0.28, w * 0.5, h * 0.5, w * 0.52);
    rimGlow.addColorStop(0, 'rgba(0,0,0,0)');
    rimGlow.addColorStop(0.82, 'rgba(0,0,0,0)');
    rimGlow.addColorStop(1, hexToRgba(mainColor, 0.22));
    vCtx.fillStyle = rimGlow;
    vCtx.fillRect(0, 0, w, h);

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
    vCtx.shadowBlur = 38;
    vCtx.strokeStyle = mainColor;
    vCtx.fillStyle = mainColor;
    vCtx.lineCap = 'round';
    vCtx.lineJoin = 'round';

    const blinkSquash = state.isBlinking ? 0.12 : 1.0;
    const emo = state.emotion;

    if (emo === 'surprised') {
      const jitterX = Math.sin(t * 28) * 2.0;
      vCtx.fillStyle = mainColor;
      vCtx.beginPath();
      vCtx.ellipse(leftEyeX + jitterX, eyeY, 46, 72 * blinkSquash, 0, 0, Math.PI * 2);
      vCtx.fill();
      vCtx.beginPath();
      vCtx.ellipse(rightEyeX + jitterX, eyeY, 46, 72 * blinkSquash, 0, 0, Math.PI * 2);
      vCtx.fill();

      vCtx.fillStyle = '#fff9db';
      vCtx.beginPath();
      vCtx.ellipse(leftEyeX + jitterX, eyeY, 20, 38 * blinkSquash, 0, 0, Math.PI * 2);
      vCtx.fill();
      vCtx.beginPath();
      vCtx.ellipse(rightEyeX + jitterX, eyeY, 20, 38 * blinkSquash, 0, 0, Math.PI * 2);
      vCtx.fill();

      vCtx.fillStyle = mainColor;
      vCtx.beginPath();
      vCtx.ellipse(mouthX, mouthY + 26, 24, 32, 0, 0, Math.PI * 2);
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
    } else {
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
    }

    vCtx.restore();
    vCtx.restore();
    visorTexture.needsUpdate = true;
  }

  // Lightweight materials (no heavy MeshPhysicalMaterial / clearcoat)
  const armorMat = isLowEndMobile
    ? new THREE.MeshLambertMaterial({ color: 0xfcfaf5 })
    : new THREE.MeshStandardMaterial({ color: 0xfcfaf5, metalness: 0.10, roughness: 0.22 });

  const mats = {
    pearlArmor: armorMat,
    darkChassis: new THREE.MeshStandardMaterial({ color: 0x181411, metalness: 0.56, roughness: 0.25 }),
    goldTrim: new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.78, roughness: 0.18 }),
    energyGlow: new THREE.MeshStandardMaterial({ color: 0xffbe2e, emissive: 0xffaa00, emissiveIntensity: 1.35, roughness: 0.15 }),
    haloAura: new THREE.MeshBasicMaterial({ color: 0xffbe2e, transparent: true, opacity: 0.32 }),
    emblemMat: new THREE.MeshStandardMaterial({ map: emblemTexture, emissive: 0xffffff, emissiveMap: emblemTexture, emissiveIntensity: 0.95, roughness: 0.2 }),
    wingMatL: new THREE.MeshBasicMaterial({ map: wingTexL, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }),
    wingMatR: new THREE.MeshBasicMaterial({ map: wingTexR, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }),
    visorScreen: new THREE.MeshBasicMaterial({ map: visorTexture, side: THREE.DoubleSide })
  };

  const fadeableMats = Object.values(mats);
  for (const m of fadeableMats) {
    m.userData.baseOpacity = m.opacity !== undefined ? m.opacity : 1.0;
    m.userData.baseTransparent = Boolean(m.transparent);
  }

  updateEmblemAndWingTextures(state.ledBaseColor, state.trimColor);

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
    questionBadge: null
  };

  robot.root.visible = false;
  scene.add(robot.root);

  // Radial contact shadow directly under VAREN's feet
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: createFootShadowTexture(),
    transparent: true,
    opacity: 0.65,
    depthWrite: false
  });
  contactShadowMat.userData.baseOpacity = 0.65;
  contactShadowMat.userData.baseTransparent = true;

  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.55), contactShadowMat);
  contactShadow.rotation.x = -Math.PI * 0.39;
  contactShadow.position.set(0, 0, 0);
  contactShadow.visible = false;
  scene.add(contactShadow);

  const makeMesh = (geo, mat) => new THREE.Mesh(geo, mat);

  function createRoundedBoxGeo(w, h, d, r = 0.06, segs = 3) {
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
      bevelSegments: Math.min(segs, isLowEndMobile ? 2 : 3),
      steps: 1,
      bevelSize: radius,
      bevelThickness: bevThick,
      curveSegments: isLowEndMobile ? 4 : 6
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
  robot.pelvis.position.set(0, PELVIS_REST_Y, 0);
  robot.root.add(robot.pelvis);

  const pelvisGeo = new THREE.SphereGeometry(0.22, SEG_RAD + 4, SEG_RAD);
  const pPos = pelvisGeo.attributes.position;
  for (let i = 0; i < pPos.count; i++) {
    let x = pPos.getX(i), y = pPos.getY(i), z = pPos.getZ(i);
    x *= y < 0 ? 0.65 + (y + 0.22) * 1.4 : 0.92;
    pPos.setXYZ(i, x, y * 0.88, z * 0.82);
  }
  pelvisGeo.computeVertexNormals();
  robot.pelvis.add(makeMesh(pelvisGeo, mats.pearlArmor));

  for (const side of [-1, 1]) {
    const beltCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.06, 0.185),
      new THREE.Vector3(side * 0.13, 0.05, 0.165),
      new THREE.Vector3(side * 0.20, 0.12, 0.02),
      new THREE.Vector3(0, 0.08, -0.17)
    ]);
    robot.pelvis.add(new THREE.Mesh(new THREE.TubeGeometry(beltCurve, 14, 0.012, 6, false), mats.goldTrim));
  }

  const waistCoreGeo = createCurvedLimbGeo(0.22, SEG_RAD, 6, (t) => {
    const w = 0.13 + Math.pow(t - 0.5, 2) * 0.14;
    return { rx: w, rz: w * 0.84, offsetX: 0, offsetZ: 0 };
  });
  const waistCore = makeMesh(waistCoreGeo, mats.darkChassis);
  waistCore.position.set(0, 0.16, 0);
  robot.pelvis.add(waistCore);

  robot.torso.position.set(0, 0.20, 0);
  robot.pelvis.add(robot.torso);

  const innerTorsoGeo = createCurvedLimbGeo(0.54, SEG_RAD + 2, 10, (t) => {
    const r = 0.135 + Math.pow(1 - t, 1.35) * 0.21;
    return { rx: r * 1.04, rz: r * 0.78, offsetX: 0, offsetZ: Math.sin((1 - t) * Math.PI) * 0.025 };
  });
  const innerTorsoMesh = makeMesh(innerTorsoGeo, mats.darkChassis);
  innerTorsoMesh.position.set(0, 0.27, 0);
  robot.torso.add(innerTorsoMesh);

  const chestArmorGeo = new THREE.CylinderGeometry(1, 1, 0.58, isLowEndMobile ? 20 : 28, 12, false);
  const cPos = chestArmorGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const vx = cPos.getX(i), vy = cPos.getY(i), vz = cPos.getZ(i);
    const t = Math.max(0, Math.min(1, (0.29 - vy) / 0.58));
    const rx = 0.12 + Math.pow(1 - t, 1.15) * 0.265;
    const rz = 0.10 + Math.pow(1 - t, 1.1) * 0.195;
    let x = vx * rx;
    const z = vz * rz + Math.sin(t * Math.PI) * 0.035;
    let y = vy;
    if (vz > 0.2 && t > 0.55) y -= Math.max(0, 1 - Math.abs(vx) * 1.1) * (t - 0.55) * 0.24;
    if (t > 0.45 && Math.abs(vx) > 0.65) x *= 0.90;
    cPos.setXYZ(i, x, y, z);
  }
  chestArmorGeo.computeVertexNormals();
  const chestArmorMesh = makeMesh(chestArmorGeo, mats.pearlArmor);
  chestArmorMesh.position.set(0, 0.29, 0.015);
  robot.torso.add(chestArmorMesh);

  for (const side of [-1, 1]) {
    const seamCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.31, 0.52, 0.14),
      new THREE.Vector3(side * 0.23, 0.34, 0.265),
      new THREE.Vector3(side * 0.12, 0.14, 0.225),
      new THREE.Vector3(0, -0.05, 0.165)
    ]);
    robot.torso.add(new THREE.Mesh(new THREE.TubeGeometry(seamCurve, 16, 0.012, 7, false), mats.energyGlow));
  }

  const diamondGroup = new THREE.Group();
  diamondGroup.position.set(0, 0.31, 0.265);
  diamondGroup.rotation.x = -0.10;
  robot.torso.add(diamondGroup);

  const outerDiamond = makeMesh(createRoundedBoxGeo(0.24, 0.24, 0.055, 0.025, 2), mats.goldTrim);
  outerDiamond.rotation.z = Math.PI / 4;
  diamondGroup.add(outerDiamond);

  const innerDiamond = makeMesh(createRoundedBoxGeo(0.185, 0.185, 0.062, 0.018, 2), mats.darkChassis);
  innerDiamond.rotation.z = Math.PI / 4;
  innerDiamond.position.z = 0.006;
  diamondGroup.add(innerDiamond);

  robot.chestOrb = new THREE.Mesh(new THREE.SphereGeometry(0.072, SEG_RAD, SEG_RAD), mats.energyGlow);
  robot.chestOrb.scale.set(1, 1, 0.55);
  robot.chestOrb.position.z = 0.032;
  diamondGroup.add(robot.chestOrb);

  const neckMesh = makeMesh(new THREE.CylinderGeometry(0.095, 0.115, 0.20, SEG_RAD), mats.darkChassis);
  neckMesh.position.set(0, 0.61, 0);
  robot.torso.add(neckMesh);

  const neckCollar = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.018, 10, SEG_RAD), mats.goldTrim);
  neckCollar.rotation.x = Math.PI / 2 + 0.08;
  neckCollar.position.set(0, 0.56, 0.01);
  robot.torso.add(neckCollar);

  function buildWing(side) {
    const wingPivot = new THREE.Group();
    wingPivot.position.set(side * 0.20, 0.50, -0.14);

    const wGeo = new THREE.PlaneGeometry(1.18, 2.45, 10, 14);
    const pos = wGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i);
      const ny = (1.225 - py) / 2.45;
      pos.setZ(i, Math.sin(ny * Math.PI) * 0.22 - ny * 0.16 + Math.pow(px * 0.5, 2) * 0.14);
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
  robot.torso.add(robot.leftWing, robot.rightWing);

  // Head & Visor (32x24 mobile helmet)
  robot.head.position.set(0, 0.68, 0);
  robot.torso.add(robot.head);

  const headCenterY = 0.48;
  const visorHalfW = 0.495;
  const visorHalfH = 0.355;
  const visorOffsetY = -0.02;

  const helmetGeo = new THREE.SphereGeometry(1.0, isLowEndMobile ? 28 : 32, isLowEndMobile ? 20 : 24);
  const hPos = helmetGeo.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    const x = hPos.getX(i) * 0.65;
    const y = hPos.getY(i) * 0.52;
    let z = hPos.getZ(i) * 0.55;
    if (z > 0.10) {
      const superDist = Math.pow(Math.abs(x) / visorHalfW, 2.3) + Math.pow(Math.abs(y - visorOffsetY) / visorHalfH, 2.3);
      if (superDist < 1.08) {
        const blend = Math.max(0, Math.min(1, (1.08 - superDist) / 0.25));
        z = z * (1 - blend) + Math.min(z, 0.30) * blend;
      }
    }
    hPos.setXYZ(i, x, y, z);
  }
  helmetGeo.computeVertexNormals();

  const helmetMesh = makeMesh(helmetGeo, mats.pearlArmor);
  helmetMesh.position.set(0, headCenterY, 0);
  robot.head.add(helmetMesh);

  function createCurvedVisorDomeGeo(a, b, zCenter, zEdge, rings = 14, segs = 36) {
    const geo = new THREE.BufferGeometry();
    const vertices = [], normals = [], uvs = [], indices = [];
    for (let r = 0; r <= rings; r++) {
      const frac = Math.max(0.002, r / rings);
      const z = zCenter - (zCenter - zEdge) * (frac * frac);
      for (let s = 0; s <= segs; s++) {
        const theta = (s / segs) * Math.PI * 2;
        const ct = Math.cos(theta), st = Math.sin(theta);
        const x = a * Math.sign(ct) * Math.pow(Math.abs(ct), 0.78) * frac;
        const y = b * Math.sign(st) * Math.pow(Math.abs(st), 0.78) * frac;
        vertices.push(x, y, z);
        const nLen = Math.hypot(x * 0.35, y * 0.35, 1.0) || 1;
        normals.push((x * 0.35) / nLen, (y * 0.35) / nLen, 1.0 / nLen);
        uvs.push((x / (2 * a)) + 0.5, (y / (2 * b)) + 0.5);
      }
    }
    const stride = segs + 1;
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < segs; s++) {
        const i0 = r * stride + s;
        indices.push(i0, i0 + stride, i0 + 1, i0 + 1, i0 + stride, i0 + stride + 1);
      }
    }
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return geo;
  }

  robot.visorMesh = new THREE.Mesh(
    createCurvedVisorDomeGeo(visorHalfW, visorHalfH, 0.568, 0.438, isLowEndMobile ? 12 : 16, isLowEndMobile ? 32 : 40),
    mats.visorScreen
  );
  robot.visorMesh.position.set(0, headCenterY + visorOffsetY, 0);
  robot.head.add(robot.visorMesh);

  function createCurvedVisorRimMesh(a, b, zEdge, tubeRadius, mat, zOffset = 0) {
    const pts = [];
    const steps = 40;
    for (let i = 0; i < steps; i++) {
      const th = (i / steps) * Math.PI * 2;
      const ct = Math.cos(th), st = Math.sin(th);
      const x = a * Math.sign(ct) * Math.pow(Math.abs(ct), 0.78);
      const y = b * Math.sign(st) * Math.pow(Math.abs(st), 0.78);
      pts.push(new THREE.Vector3(x, y, zEdge + zOffset - 0.045 * (x * x) / (a * a) + 0.015 * (y * y) / (b * b)));
    }
    const mesh = makeMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 40, tubeRadius, 8, true), mat);
    mesh.position.set(0, headCenterY + visorOffsetY, 0);
    return mesh;
  }

  robot.head.add(createCurvedVisorRimMesh(visorHalfW + 0.008, visorHalfH + 0.008, 0.445, 0.022, mats.goldTrim, 0));
  robot.head.add(createCurvedVisorRimMesh(visorHalfW + 0.032, visorHalfH + 0.032, 0.432, 0.028, mats.pearlArmor, -0.005));

  robot.haloGroup.position.set(0, headCenterY + 0.68, 0.03);
  robot.haloGroup.rotation.x = 0.18;
  robot.haloGroup.rotation.z = -0.09;
  robot.head.add(robot.haloGroup);

  const haloCore = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.024, 12, 32), mats.energyGlow);
  haloCore.rotation.x = Math.PI / 2;
  robot.haloGroup.add(haloCore);

  const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.046, 10, 28), mats.haloAura);
  haloOuter.rotation.x = Math.PI / 2;
  robot.haloGroup.add(haloOuter);

  const qCanvas = document.createElement('canvas');
  qCanvas.width = 128; qCanvas.height = 128;
  const qCtx = qCanvas.getContext('2d');
  qCtx.font = '800 92px sans-serif';
  qCtx.textAlign = 'center';
  qCtx.textBaseline = 'middle';
  qCtx.shadowColor = '#ffbe2e';
  qCtx.shadowBlur = 16;
  qCtx.fillStyle = '#ffbe2e';
  qCtx.fillText('?', 64, 66);
  const qTex = new THREE.CanvasTexture(qCanvas);
  qTex.colorSpace = THREE.SRGBColorSpace;
  robot.questionBadge = new THREE.Sprite(new THREE.SpriteMaterial({ map: qTex, transparent: true }));
  robot.questionBadge.scale.set(0.42, 0.42, 0.42);
  robot.questionBadge.position.set(0.75, headCenterY + 0.58, 0.25);
  robot.questionBadge.visible = false;
  robot.head.add(robot.questionBadge);

  function buildEarPod(side) {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 0.64, headCenterY - 0.01, 0.01);
    earGroup.rotation.z = -side * Math.PI / 2;
    earGroup.rotation.y = side * 0.08;

    const cushion = makeMesh(new THREE.CylinderGeometry(0.27, 0.29, 0.10, SEG_RAD), mats.goldTrim);
    cushion.scale.set(1.0, 1.0, 1.12);
    cushion.position.y = 0.03;
    earGroup.add(cushion);

    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.016, 10, SEG_RAD), mats.energyGlow);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.scale.set(1.0, 1.12, 1.0);
    glowRing.position.y = 0.065;
    earGroup.add(glowRing);

    const emblemCap = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.245, 0.04, SEG_RAD), mats.emblemMat);
    emblemCap.scale.set(1.0, 1.0, 1.12);
    emblemCap.position.y = 0.082;
    earGroup.add(emblemCap);

    const finPivot = new THREE.Group();
    finPivot.position.set(side * 0.57, headCenterY + 0.26, 0.05);
    finPivot.rotation.z = -side * 0.24;

    const outerFinGeo = new THREE.ConeGeometry(0.085, 0.30, 12);
    outerFinGeo.scale(0.52, 1.0, 1.18);
    const outerFin = makeMesh(outerFinGeo, mats.goldTrim);
    outerFin.position.y = 0.13;
    finPivot.add(outerFin);

    const innerFinGeo = new THREE.ConeGeometry(0.052, 0.22, 10);
    innerFinGeo.scale(0.58, 1.0, 1.12);
    const innerFin = new THREE.Mesh(innerFinGeo, mats.energyGlow);
    innerFin.position.set(-side * 0.015, 0.11, 0.015);
    finPivot.add(innerFin);

    return { earGroup, finPivot };
  }

  const leftEar = buildEarPod(-1), rightEar = buildEarPod(1);
  robot.head.add(leftEar.earGroup, leftEar.finPivot, rightEar.earGroup, rightEar.finPivot);
  robot.leftEarFin = leftEar.finPivot;
  robot.rightEarFin = rightEar.finPivot;

  function buildArm(side) {
    const shoulderGroup = new THREE.Group();
    shoulderGroup.position.set(side * 0.37, 0.48, 0.0);

    const pauldronGeo = new THREE.SphereGeometry(0.135, SEG_RAD, 12, 0, Math.PI * 2, 0, Math.PI * 0.58);
    pauldronGeo.scale(1.18, 0.85, 1.04);
    const pauldron = makeMesh(pauldronGeo, mats.pearlArmor);
    pauldron.position.set(side * 0.04, 0.03, 0);
    pauldron.rotation.z = -side * 0.48;
    shoulderGroup.add(pauldron);

    const pauldronRim = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.014, 8, SEG_RAD), mats.goldTrim);
    pauldronRim.position.set(side * 0.04, 0.005, 0);
    pauldronRim.rotation.x = Math.PI / 2;
    pauldronRim.rotation.y = -side * 0.48;
    shoulderGroup.add(pauldronRim);

    const shBall = makeMesh(new THREE.SphereGeometry(0.098, SEG_RAD, 12), mats.darkChassis);
    shBall.position.set(side * 0.04, -0.02, 0);
    shoulderGroup.add(shBall);

    const upperArm = makeMesh(createCurvedLimbGeo(0.32, SEG_RAD, 8, (t) => {
      const r = 0.078 - t * 0.008 + Math.sin(t * Math.PI) * 0.008;
      return { rx: r, rz: r * 1.04, offsetX: 0, offsetZ: 0 };
    }), mats.pearlArmor);
    upperArm.position.set(side * 0.07, -0.18, 0);
    upperArm.rotation.z = side * 0.08;
    shoulderGroup.add(upperArm);

    const elbowGroup = new THREE.Group();
    elbowGroup.position.set(side * 0.085, -0.35, 0);
    shoulderGroup.add(elbowGroup);

    elbowGroup.add(makeMesh(new THREE.SphereGeometry(0.076, SEG_RAD, 12), mats.darkChassis));

    const forearmMesh = makeMesh(createCurvedLimbGeo(0.38, SEG_RAD, 10, (t) => {
      const curveR = 0.078 + Math.sin(t * Math.PI * 0.85) * 0.036;
      return { rx: curveR * 0.94, rz: curveR * 1.08, offsetX: 0, offsetZ: Math.sin(t * Math.PI) * 0.012 };
    }), mats.pearlArmor);
    forearmMesh.position.set(0, -0.21, 0);
    elbowGroup.add(forearmMesh);

    const wristCuff = makeMesh(new THREE.TorusGeometry(0.096, 0.016, 8, SEG_RAD), mats.goldTrim);
    wristCuff.rotation.x = Math.PI / 2;
    wristCuff.position.set(0, -0.39, 0);
    elbowGroup.add(wristCuff);

    const wristGroup = new THREE.Group();
    wristGroup.position.set(0, -0.41, 0);
    elbowGroup.add(wristGroup);

    const palmMesh = makeMesh(createRoundedBoxGeo(0.155, 0.135, 0.075, 0.03, 2), mats.pearlArmor);
    palmMesh.position.set(0, -0.07, 0);
    wristGroup.add(palmMesh);

    const palmOrb = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.022, 12), mats.energyGlow);
    palmOrb.rotation.x = Math.PI / 2;
    palmOrb.position.set(0, -0.072, 0.037);
    wristGroup.add(palmOrb);

    const fingers = [];
    const fingerRadii = [0.98, 1.08, 1.0, 0.84];
    for (let f = 0; f < 4; f++) {
      const fRoot = new THREE.Group();
      const fanAngle = -side * (0.15 - f * 0.10);
      fRoot.position.set(-side * (0.054 - f * 0.036), -0.14, 0);
      fRoot.rotation.z = fanAngle;
      const seg1 = makeMesh(new THREE.CylinderGeometry(0.016, 0.015, 0.058 * fingerRadii[f], 8), mats.pearlArmor);
      seg1.position.y = -0.032 * fingerRadii[f];
      fRoot.add(seg1);
      const fTip = new THREE.Group();
      fTip.position.y = -0.064 * fingerRadii[f];
      fRoot.add(fTip);
      const seg2 = makeMesh(new THREE.CylinderGeometry(0.014, 0.012, 0.050 * fingerRadii[f], 8), mats.pearlArmor);
      seg2.position.y = -0.027 * fingerRadii[f];
      fTip.add(seg2);
      wristGroup.add(fRoot);
      fingers.push({ root: fRoot, tip: fTip, isThumb: false, side, fanZ: fanAngle });
    }

    const thumbRoot = new THREE.Group();
    thumbRoot.position.set(-side * 0.082, -0.075, 0.015);
    thumbRoot.rotation.z = -side * 0.65;
    const tSeg1 = makeMesh(new THREE.CylinderGeometry(0.017, 0.015, 0.052, 8), mats.pearlArmor);
    tSeg1.position.y = -0.028;
    thumbRoot.add(tSeg1);
    const thumbTip = new THREE.Group();
    thumbTip.position.y = -0.056;
    thumbRoot.add(thumbTip);
    const tSeg2 = makeMesh(new THREE.CylinderGeometry(0.015, 0.012, 0.044, 8), mats.pearlArmor);
    tSeg2.position.y = -0.022;
    thumbTip.add(tSeg2);
    wristGroup.add(thumbRoot);
    fingers.push({ root: thumbRoot, tip: thumbTip, isThumb: true, side, fanZ: -side * 0.65 });

    return { shoulderGroup, elbowGroup, wristGroup, fingers };
  }

  const leftArm = buildArm(-1), rightArm = buildArm(1);
  robot.torso.add(leftArm.shoulderGroup, rightArm.shoulderGroup);
  robot.leftShoulder = leftArm.shoulderGroup; robot.leftElbow = leftArm.elbowGroup; robot.leftWrist = leftArm.wristGroup; robot.leftFingers = leftArm.fingers;
  robot.rightShoulder = rightArm.shoulderGroup; robot.rightElbow = rightArm.elbowGroup; robot.rightWrist = rightArm.wristGroup; robot.rightFingers = rightArm.fingers;

  function buildLeg(side) {
    const hipGroup = new THREE.Group();
    hipGroup.position.set(side * 0.175, -0.04, 0);

    const hipBall = makeMesh(new THREE.SphereGeometry(0.095, SEG_RAD, 12), mats.darkChassis);
    hipBall.position.x = side * 0.02;
    hipGroup.add(hipBall);

    const thighMesh = makeMesh(createCurvedLimbGeo(0.52, SEG_RAD, 10, (t) => {
      const r = 0.115 * (1 - t * 0.24) + Math.sin(t * Math.PI) * 0.018;
      return { rx: r * 0.96, rz: r * 1.08, offsetX: 0, offsetZ: Math.sin(t * Math.PI) * 0.022 };
    }), mats.pearlArmor);
    thighMesh.position.set(side * 0.025, -0.28, 0);
    hipGroup.add(thighMesh);

    const kneeGroup = new THREE.Group();
    kneeGroup.position.set(side * 0.025, -0.56, 0);
    hipGroup.add(kneeGroup);

    kneeGroup.add(makeMesh(new THREE.SphereGeometry(0.088, SEG_RAD, 12), mats.darkChassis));
    const kneeRing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.014, 8, SEG_RAD), mats.energyGlow);
    kneeRing.rotation.y = Math.PI / 2;
    kneeGroup.add(kneeRing);

    const ankleGroup = new THREE.Group();
    ankleGroup.position.set(0, -0.04, 0);
    kneeGroup.add(ankleGroup);

    const shinMesh = makeMesh(createCurvedLimbGeo(0.62, SEG_RAD + 2, 14, (t) => {
      const sFlare = Math.pow(t, 1.35);
      const rx = 0.092 + sFlare * 0.125 + Math.sin(t * Math.PI) * 0.012;
      const rz = 0.100 + sFlare * 0.145 + Math.sin(t * Math.PI) * 0.015;
      return { rx, rz, offsetX: 0, offsetZ: -Math.sin(t * Math.PI * 0.7) * 0.018 + t * 0.025 };
    }), mats.pearlArmor);
    shinMesh.position.set(0, -0.33, 0.0);
    ankleGroup.add(shinMesh);

    const shinBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.022, SEG_RAD), mats.emblemMat);
    shinBadge.rotation.z = -side * (Math.PI / 2 - 0.22);
    shinBadge.position.set(side * 0.175, -0.36, 0.02);
    ankleGroup.add(shinBadge);

    const footArchMesh = makeMesh(createRoundedBoxGeo(0.36, 0.15, 0.44, 0.065, 2), mats.pearlArmor);
    footArchMesh.position.set(0, -0.64, 0.05);
    ankleGroup.add(footArchMesh);

    const toeCapGeo = new THREE.SphereGeometry(0.175, SEG_RAD, 12);
    toeCapGeo.scale(1.02, 0.64, 1.36);
    const toeCapMesh = makeMesh(toeCapGeo, mats.darkChassis);
    toeCapMesh.position.set(0, -0.68, 0.17);
    ankleGroup.add(toeCapMesh);

    const soleGlowMesh = new THREE.Mesh(createRoundedBoxGeo(0.33, 0.048, 0.48, 0.02, 2), mats.energyGlow);
    soleGlowMesh.position.set(0, -0.74, 0.10);
    ankleGroup.add(soleGlowMesh);

    return { hipGroup, kneeGroup, ankleGroup };
  }

  const leftLeg = buildLeg(-1), rightLeg = buildLeg(1);
  robot.pelvis.add(leftLeg.hipGroup, rightLeg.hipGroup);
  robot.leftHip = leftLeg.hipGroup; robot.leftKnee = leftLeg.kneeGroup; robot.leftAnkle = leftLeg.ankleGroup;
  robot.rightHip = rightLeg.hipGroup; robot.rightKnee = rightLeg.kneeGroup; robot.rightAnkle = rightLeg.ankleGroup;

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
  }

  function updateAnimation(t, dt) {
    state.blinkTimer -= dt;
    if (state.blinkTimer <= 0) {
      state.isBlinking = !state.isBlinking;
      state.blinkTimer = state.isBlinking ? 0.13 : 2.6 + Math.random() * 2.8;
    }

    drawVisorScreen(t, false);
    resetRigNeutral();

    const time = t * state.speed;
    let defaultLeftHand = 0.45;
    let defaultRightHand = 0.45;

    const isFlightPose = state.action === 'fly_hold';
    mats.energyGlow.emissiveIntensity = (isFlightPose ? 1.95 : 1.2) + Math.sin(t * (isFlightPose ? 9.0 : 5.0)) * 0.25;
    robot.haloGroup.position.y = headCenterY + 0.68 + Math.sin(t * 3.2) * 0.035;
    robot.haloGroup.rotation.z = -0.09 + Math.cos(t * 2.4) * 0.05;
    robot.haloGroup.rotation.x = 0.18 + Math.sin(t * 2.0) * 0.04;
    robot.haloGroup.visible = state.showHalo;
    robot.leftWing.visible = state.showWings;
    robot.rightWing.visible = state.showWings;

    robot.questionBadge.visible = (state.emotion === 'thinking');
    if (robot.questionBadge.visible) {
      robot.questionBadge.position.y = headCenterY + 0.56 + Math.sin(t * 4.5) * 0.05;
    }

    const act = state.action;
    if (act === 'hold_hands') {
      const b = Math.sin(time * 2.6);
      robot.pelvis.position.y = PELVIS_REST_Y + b * 0.018;
      robot.torso.rotation.x = 0.03;
      robot.head.rotation.z = 0.06;
      robot.head.rotation.y = -0.10;
      robot.leftShoulder.rotation.z = -0.46;
      robot.leftShoulder.rotation.x = -0.34;
      robot.leftElbow.rotation.x = -0.38;
      robot.leftElbow.rotation.z = -0.14;
      robot.leftWrist.rotation.y = 0.20;
      robot.rightShoulder.rotation.z = 0.26 + b * 0.03;
      robot.rightElbow.rotation.x = -0.24;
      robot.leftHip.rotation.z = -0.05; robot.rightHip.rotation.z = 0.05;
      defaultLeftHand = 0.55; defaultRightHand = 'open';
    } else if (act === 'fly_hold') {
      const bob = Math.sin(time * 4.6) * 0.03;
      robot.pelvis.position.y = PELVIS_REST_Y + bob;
      robot.pelvis.rotation.x = 0.10;
      robot.torso.rotation.x = 0.18;
      robot.head.rotation.x = -0.14;
      robot.head.rotation.z = 0.05;
      robot.leftShoulder.rotation.z = -0.46;
      robot.leftShoulder.rotation.x = -0.32;
      robot.leftElbow.rotation.x = -0.38;
      robot.leftElbow.rotation.z = -0.14;
      robot.leftWrist.rotation.y = 0.20;
      robot.rightShoulder.rotation.z = 1.24 + Math.sin(time * 4.2) * 0.11;
      robot.rightShoulder.rotation.x = -0.45;
      robot.rightElbow.rotation.x = -0.48;
      robot.leftHip.rotation.x = 0.22; robot.leftKnee.rotation.x = 0.85; robot.leftAnkle.rotation.x = 0.34;
      robot.rightHip.rotation.x = 0.34; robot.rightKnee.rotation.x = 1.04; robot.rightAnkle.rotation.x = 0.40;
      defaultLeftHand = 0.55; defaultRightHand = 'open';
    } else if (act === 'ride') {
      const vib = Math.sin(time * 14.0) * 0.012;
      robot.pelvis.position.y = PELVIS_REST_Y - 0.34 + vib;
      robot.torso.rotation.x = 0.24;
      robot.head.rotation.x = -0.14;
      robot.head.rotation.y = 0.08;
      robot.leftShoulder.rotation.x = -1.05; robot.leftShoulder.rotation.z = -0.14;
      robot.leftElbow.rotation.x = -0.52; robot.leftElbow.rotation.z = 0.14;
      robot.rightShoulder.rotation.x = -1.05; robot.rightShoulder.rotation.z = 0.14;
      robot.rightElbow.rotation.x = -0.52; robot.rightElbow.rotation.z = -0.14;
      robot.leftHip.rotation.x = -0.92; robot.leftHip.rotation.z = -0.20;
      robot.leftKnee.rotation.x = 1.32; robot.leftAnkle.rotation.x = -0.32;
      robot.rightHip.rotation.x = -0.92; robot.rightHip.rotation.z = 0.20;
      robot.rightKnee.rotation.x = 1.32; robot.rightAnkle.rotation.x = -0.32;
      defaultLeftHand = 'fist'; defaultRightHand = 'fist';
    } else if (act === 'crouch') {
      const c = state.crouchDepth;
      robot.pelvis.position.y = PELVIS_REST_Y - 0.72 * c;
      robot.torso.rotation.x = 0.16 * c;

      robot.leftHip.rotation.x = -1.25 * c; robot.leftHip.rotation.z = -0.18 * c;
      robot.leftKnee.rotation.x = 2.05 * c; robot.leftAnkle.rotation.x = -0.80 * c;
      robot.rightHip.rotation.x = -1.25 * c; robot.rightHip.rotation.z = 0.18 * c;
      robot.rightKnee.rotation.x = 2.05 * c; robot.rightAnkle.rotation.x = -0.80 * c;

      robot.leftShoulder.rotation.x = -0.52 * c; robot.leftShoulder.rotation.z = -0.12;
      robot.leftElbow.rotation.x = -1.05 * c; robot.leftElbow.rotation.z = 0.28 * c;
      robot.rightShoulder.rotation.x = -0.52 * c; robot.rightShoulder.rotation.z = 0.12;
      robot.rightElbow.rotation.x = -1.05 * c; robot.rightElbow.rotation.z = -0.28 * c;
      defaultLeftHand = 0.65; defaultRightHand = 0.65;
    } else if (act === 'jump') {
      robot.pelvis.position.y = PELVIS_REST_Y + 0.05;
      robot.pelvis.rotation.z = -0.05;
      robot.torso.rotation.z = 0.06; robot.torso.rotation.x = -0.06;
      robot.head.rotation.z = -0.10; robot.head.rotation.x = -0.08;
      robot.leftShoulder.rotation.z = -1.35; robot.leftShoulder.rotation.x = -0.50; robot.leftElbow.rotation.x = -0.45;
      robot.rightShoulder.rotation.z = 1.05; robot.rightShoulder.rotation.x = -0.38; robot.rightElbow.rotation.x = -0.55;
      robot.leftHip.rotation.x = -0.78; robot.leftKnee.rotation.x = 1.28; robot.leftAnkle.rotation.x = -0.35;
      robot.rightHip.rotation.x = -0.22; robot.rightKnee.rotation.x = 0.42; robot.rightAnkle.rotation.x = 0.30;
      defaultLeftHand = 'open'; defaultRightHand = 'open';
    } else if (act === 'land') {
      const sq = state.landingSquash;
      robot.pelvis.position.y = PELVIS_REST_Y - 0.38 * sq;
      robot.torso.rotation.x = 0.24 * sq;
      robot.head.rotation.x = -0.12 * sq;
      robot.leftHip.rotation.x = -0.65 * sq; robot.leftHip.rotation.z = -0.10 * sq;
      robot.leftKnee.rotation.x = 1.22 * sq; robot.leftAnkle.rotation.x = -0.56 * sq;
      robot.rightHip.rotation.x = -0.65 * sq; robot.rightHip.rotation.z = 0.10 * sq;
      robot.rightKnee.rotation.x = 1.22 * sq; robot.rightAnkle.rotation.x = -0.56 * sq;
      robot.leftShoulder.rotation.z = -0.30 - 0.55 * sq; robot.leftShoulder.rotation.x = 0.20 * sq; robot.leftElbow.rotation.x = -0.35 - 0.30 * sq;
      robot.rightShoulder.rotation.z = 0.30 + 0.55 * sq; robot.rightShoulder.rotation.x = 0.20 * sq; robot.rightElbow.rotation.x = -0.35 - 0.30 * sq;
      defaultLeftHand = 'open'; defaultRightHand = 'open';
    } else if (act === 'wave') {
      const bounce = Math.sin(time * 3.6);
      robot.pelvis.position.y = PELVIS_REST_Y + Math.abs(bounce) * 0.035;
      robot.pelvis.rotation.z = -0.07; robot.pelvis.rotation.y = -0.14;
      robot.torso.rotation.z = 0.08; robot.torso.rotation.y = 0.14;
      robot.head.rotation.z = -0.15 + Math.sin(time * 3.6) * 0.045; robot.head.rotation.y = 0.05;
      robot.leftShoulder.rotation.z = -1.12 + Math.sin(time * 7.2) * 0.15;
      robot.leftShoulder.rotation.x = -0.58; robot.leftElbow.rotation.x = -0.92;
      robot.leftElbow.rotation.z = -0.32 + Math.sin(time * 7.2) * 0.22; robot.leftWrist.rotation.y = 0.36;
      robot.rightShoulder.rotation.z = 0.28 + Math.sin(time * 3.6) * 0.04;
      robot.rightShoulder.rotation.x = 0.16; robot.rightElbow.rotation.x = -0.36; robot.rightWrist.rotation.y = -0.45;
      robot.leftHip.rotation.z = -0.12; robot.leftHip.rotation.x = -0.12; robot.leftKnee.rotation.x = 0.22; robot.leftAnkle.rotation.x = -0.10;
      robot.rightHip.rotation.z = 0.14; robot.rightHip.rotation.x = 0.15; robot.rightKnee.rotation.x = 0.25; robot.rightAnkle.rotation.x = -0.28;
      defaultLeftHand = 'open'; defaultRightHand = 0.55;
    } else if (act === 'walk') {
      const phase = time * 4.6;
      const stride = Math.sin(phase);
      const bounce = Math.abs(Math.cos(phase));
      robot.pelvis.position.y = PELVIS_REST_Y + bounce * 0.065;
      robot.pelvis.rotation.y = stride * 0.16;
      robot.pelvis.rotation.z = Math.cos(phase) * 0.045;
      robot.torso.rotation.x = 0.05;
      robot.torso.rotation.y = -stride * 0.18;
      robot.head.rotation.z = Math.sin(phase) * 0.05;
      robot.leftHip.rotation.x = stride * 0.54; robot.leftKnee.rotation.x = Math.max(0, -stride * 0.58); robot.leftAnkle.rotation.x = -stride * 0.22;
      robot.rightHip.rotation.x = -stride * 0.54; robot.rightKnee.rotation.x = Math.max(0, stride * 0.58); robot.rightAnkle.rotation.x = stride * 0.22;
      robot.leftShoulder.rotation.z = -0.24; robot.leftShoulder.rotation.x = -stride * 0.48; robot.leftElbow.rotation.x = -0.35 - Math.max(0, stride) * 0.25;
      robot.rightShoulder.rotation.z = 0.24; robot.rightShoulder.rotation.x = stride * 0.48; robot.rightElbow.rotation.x = -0.35 - Math.max(0, -stride) * 0.25;
      defaultLeftHand = 0.45; defaultRightHand = 0.45;
    } else if (act === 'idle') {
      const b = Math.sin(time * 2.6);
      robot.pelvis.position.y = PELVIS_REST_Y + b * 0.025;
      robot.torso.rotation.x = b * 0.02;
      robot.head.rotation.z = Math.sin(time * 1.4) * 0.04;
      robot.leftShoulder.rotation.z = -0.28 - b * 0.04; robot.leftElbow.rotation.x = -0.26;
      robot.rightShoulder.rotation.z = 0.28 + b * 0.04; robot.rightElbow.rotation.x = -0.26;
      robot.leftHip.rotation.z = -0.06; robot.rightHip.rotation.z = 0.06;
      defaultLeftHand = 'open'; defaultRightHand = 'open';
    }

    applyHandGesture(robot.leftFingers, defaultLeftHand);
    applyHandGesture(robot.rightFingers, defaultRightHand);

    robot.head.rotation.y += state.scriptedHeadYaw;
    robot.head.rotation.z += state.scriptedHeadRoll;
    robot.head.rotation.x += state.scriptedHeadPitch;

    if (state.eyeTracking) {
      robot.head.rotation.y += state.lookTarget.x * 0.36;
      robot.head.rotation.x += -state.lookTarget.y * 0.22;
    }

    const finAngle = (state.emotion === 'excited' || state.emotion === 'surprised') ? 0.08 : 0.24;
    const finWiggle = Math.sin(t * 12) * (state.emotion === 'excited' ? 0.12 : 0.025);
    robot.leftEarFin.rotation.z = finAngle + finWiggle;
    robot.rightEarFin.rotation.z = -finAngle - finWiggle;

    const unfurl = Math.max(0, Math.min(1, state.wingUnfurl));
    robot.leftWing.scale.set(0.28 + 0.72 * unfurl, 0.32 + 0.68 * unfurl, 0.50 + 0.50 * unfurl);
    robot.rightWing.scale.set(0.28 + 0.72 * unfurl, 0.32 + 0.68 * unfurl, 0.50 + 0.50 * unfurl);

    const wingSpeed = act === 'fly_hold' ? 10.5 : (act === 'jump' ? 8.5 : 2.8);
    const wingAmp = act === 'fly_hold' ? 0.22 : 0.12;
    const wingFlap = Math.sin(t * wingSpeed) * wingAmp * unfurl;
    const tuckYaw = (1.0 - unfurl) * 0.85;
    robot.leftWing.rotation.y = -0.15 + wingFlap + tuckYaw;
    robot.leftWing.rotation.z = -0.06 + Math.cos(t * wingSpeed) * 0.05 * unfurl;
    robot.rightWing.rotation.y = 0.15 - wingFlap - tuckYaw;
    robot.rightWing.rotation.z = 0.06 - Math.cos(t * wingSpeed) * 0.05 * unfurl;
  }

  let currentOpacity = 1.0;
  function setOpacity(alpha) {
    const a = Math.max(0, Math.min(1, alpha));
    if (Math.abs(a - currentOpacity) < 0.002 && a !== 1.0 && a !== 0.0) return;
    currentOpacity = a;
    for (const m of fadeableMats) {
      m.transparent = a < 0.999 || m.userData.baseTransparent;
      m.opacity = m.userData.baseOpacity * a;
    }
    contactShadowMat.opacity = contactShadowMat.userData.baseOpacity * a;
  }

  function setLegsVisible(visible) {
    const v = Boolean(visible);
    robot.leftHip.visible = v;
    robot.rightHip.visible = v;
  }

  drawVisorScreen(0, true);

  return {
    root: robot.root,
    leftWrist: robot.leftWrist,
    contactShadow,
    state,
    update: updateAnimation,
    setOpacity,
    setLegsVisible,
    forceVisorRedraw: () => drawVisorScreen(lastVisorDrawTime, true)
  };
}
