import * as THREE from 'three';

function createGirlShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(6, 5, 4, 0.62)');
  g.addColorStop(0.5, 'rgba(8, 6, 4, 0.30)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpAngle(current, target, alpha) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

/**
 * Builds the 3D Chibi Girl Character Rig ported cleanly from girl.html to Three.js r160:
 * - tex.colorSpace = THREE.SRGBColorSpace (no deprecated sRGBEncoding)
 * - Lightweight MeshStandardMaterial on sunglasses (no clearcoat MeshPhysicalMaterial)
 * - Reduced mobile segment counts & texture sizes (128x128 cloth, 512x256 face)
 * - No real-time shadow maps; uses a lightweight radial contact shadow PlaneGeometry
 */
export function createGirlRig(scene, isLowEndMobile = false, options = {}) {
  // 1. Procedural Textures (scaled cleanly for low-end mobile GPUs)
  function createWovenClothBumpMap() {
    const size = isLowEndMobile ? 128 : 256;
    const step = isLowEndMobile ? 2 : 4;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const checker = ((x + y) / step) % 2 === 0;
        const v = checker ? 148 + Math.random() * 18 : 104 + Math.random() * 18;
        ctx.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`;
        ctx.fillRect(x, y, step, step);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    return tex;
  }

  function createWarmTanFaceTexture() {
    const c = document.createElement('canvas');
    c.width = isLowEndMobile ? 512 : 1024;
    c.height = isLowEndMobile ? 256 : 512;
    const ctx = c.getContext('2d');
    ctx.save();
    ctx.setTransform(c.width / 1024, 0, 0, c.height / 512, 0, 0);

    const baseGrad = ctx.createLinearGradient(0, 0, 0, 512);
    baseGrad.addColorStop(0.0, '#d0946d');
    baseGrad.addColorStop(0.45, '#dda580');
    baseGrad.addColorStop(0.75, '#d59973');
    baseGrad.addColorStop(1.0, '#c2845e');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, 1024, 512);

    function drawBlush(cx, cy, rx, ry, alpha) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1.0, ry / rx);
      const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      rg.addColorStop(0.0, `rgba(228, 106, 90, ${alpha})`);
      rg.addColorStop(0.55, `rgba(224, 112, 94, ${alpha * 0.45})`);
      rg.addColorStop(1.0, 'rgba(224, 112, 94, 0.0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    drawBlush(512 - 86, 296, 60, 42, 0.48);
    drawBlush(512 + 86, 296, 60, 42, 0.48);
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = isLowEndMobile ? 2 : 4;
    return tex;
  }

  function createDesignerLensTexture() {
    const c = document.createElement('canvas');
    c.width = isLowEndMobile ? 128 : 256;
    c.height = isLowEndMobile ? 128 : 256;
    const ctx = c.getContext('2d');
    ctx.save();
    ctx.setTransform(c.width / 256, 0, 0, c.height / 256, 0, 0);

    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#07080c');
    grad.addColorStop(0.45, '#121015');
    grad.addColorStop(0.82, '#241b17');
    grad.addColorStop(1.0, '#38271e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(-0.55);
    const sheen = ctx.createLinearGradient(-140, 0, 140, 0);
    sheen.addColorStop(0.0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.42, 'rgba(255,252,245,0.03)');
    sheen.addColorStop(0.50, 'rgba(255,252,245,0.22)');
    sheen.addColorStop(0.58, 'rgba(255,252,245,0.04)');
    sheen.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(-160, -180, 320, 360);
    ctx.restore();
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const clothBump = createWovenClothBumpMap();
  const designerLensTex = createDesignerLensTexture();

  // Lightweight materials (no clearcoat MeshPhysicalMaterial for mobile 60 FPS)
  const mats = {
    faceSkin: new THREE.MeshStandardMaterial({
      map: createWarmTanFaceTexture(),
      roughness: 0.62,
      metalness: 0.0
    }),
    skin: new THREE.MeshStandardMaterial({
      color: 0xd9a07b,
      roughness: 0.62,
      metalness: 0.0
    }),
    undercapCream: new THREE.MeshStandardMaterial({
      color: 0xf4eee6,
      bumpMap: clothBump,
      bumpScale: 0.004,
      roughness: 0.90,
      metalness: 0.0,
      side: THREE.DoubleSide
    }),
    hijabChestnut: new THREE.MeshStandardMaterial({
      color: 0x8b5a36,
      bumpMap: clothBump,
      bumpScale: 0.006,
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide
    }),
    dressCream: new THREE.MeshStandardMaterial({
      color: 0xf3eee6,
      bumpMap: clothBump,
      bumpScale: 0.0045,
      roughness: 0.90,
      metalness: 0.0,
      side: THREE.DoubleSide
    }),
    dressShadow: new THREE.MeshStandardMaterial({
      color: 0xcfc4b4,
      roughness: 0.95,
      side: THREE.DoubleSide
    }),
    shoeCream: new THREE.MeshStandardMaterial({
      color: 0xeae2d6,
      roughness: 0.68,
      metalness: 0.02
    }),
    shoeSole: new THREE.MeshStandardMaterial({
      color: 0x9c866d,
      roughness: 0.82
    }),
    sunglassFrame: new THREE.MeshStandardMaterial({
      color: 0x101114,
      roughness: 0.16,
      metalness: 0.12,
      side: THREE.DoubleSide
    }),
    sunglassLens: new THREE.MeshStandardMaterial({
      map: designerLensTex,
      color: 0xffffff,
      roughness: 0.06,
      metalness: 0.42,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide
    }),
    sunglassGold: new THREE.MeshStandardMaterial({
      color: 0xd8b26e,
      metalness: 0.88,
      roughness: 0.24
    })
  };

  const fadeableMats = Object.values(mats);
  for (const m of fadeableMats) {
    m.userData.baseOpacity = m.opacity !== undefined ? m.opacity : 1.0;
    m.userData.baseTransparent = Boolean(m.transparent);
  }

  const makeMesh = (geo, mat) => new THREE.Mesh(geo, mat);

  // Poly-count budgets tuned cleanly for mobile vs desktop
  const DRESS_SEGS = isLowEndMobile ? 26 : 42;
  const HEAD_W = isLowEndMobile ? 20 : 36;
  const HEAD_H = isLowEndMobile ? 16 : 28;
  const LIMB_SEGS = isLowEndMobile ? 10 : 16;
  const FOLD_RAD = isLowEndMobile ? 10 : 14;
  const FOLD_TUB = isLowEndMobile ? 20 : 32;

  const charRoot = new THREE.Group();
  charRoot.visible = Boolean(options.initiallyVisible); // Zero draw calls when hidden
  scene.add(charRoot);

  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: createGirlShadowTexture(),
    transparent: true,
    opacity: 0.62,
    depthWrite: false
  });
  contactShadowMat.userData.baseOpacity = 0.62;
  contactShadowMat.userData.baseTransparent = true;

  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.18), contactShadowMat);
  contactShadow.rotation.x = -Math.PI * 0.39;
  contactShadow.visible = false;
  if (options.showShadow !== false) {
    scene.add(contactShadow);
  }

  const rig = {
    root: charRoot,
    contactShadow,
    bodyRoot: new THREE.Group(),
    dressGroup: new THREE.Group(),
    torso: new THREE.Group(),
    head: new THREE.Group(),
    hijabTail: new THREE.Group(),
    leftShoulder: null,
    leftElbow: null,
    leftHand: null,
    rightShoulder: null,
    rightElbow: null,
    rightHand: null,
    leftHip: null,
    rightHip: null,
    twirlAngle: 0,
    lookSmooth: { x: 0, y: 0 },
    // Pre-allocated reusable pose struct (zero per-frame allocations)
    _pose: {
      bodyY: 0, bodyScaleY: 1, bodyRotX: 0, bodyRotY: 0, bodyRotZ: 0,
      torsoRotX: 0, torsoRotY: 0, torsoRotZ: 0,
      dressRotX: 0, dressRotZ: 0,
      headRotX: 0, headRotY: 0, headRotZ: 0,
      lShX: 0, lShY: 0, lShZ: -0.24, lElX: -0.20, lElZ: 0, lHandX: 0, lHandY: 0.45, lHandZ: 0,
      rShX: 0, rShY: 0, rShZ: 0.24, rElX: -0.20, rElZ: 0, rHandX: 0, rHandY: -0.45, rHandZ: 0,
      lHipX: 0, lHipZ: 0, rHipX: 0, rHipZ: 0
    }
  };

  charRoot.add(rig.bodyRoot);

  // 4A. Pleated Cream A-line Dress
  rig.dressGroup.position.set(0, 0.14, 0);
  rig.bodyRoot.add(rig.dressGroup);

  const dressPoints = [
    new THREE.Vector2(0.39, 0.00),
    new THREE.Vector2(0.385, 0.03),
    new THREE.Vector2(0.355, 0.18),
    new THREE.Vector2(0.310, 0.38),
    new THREE.Vector2(0.258, 0.58),
    new THREE.Vector2(0.212, 0.76),
    new THREE.Vector2(0.182, 0.88),
    new THREE.Vector2(0.125, 0.94),
    new THREE.Vector2(0.06, 0.94)
  ];
  const dressGeo = new THREE.LatheGeometry(dressPoints, DRESS_SEGS);
  const dPos = dressGeo.attributes.position;
  for (let i = 0; i < dPos.count; i++) {
    const vx = dPos.getX(i), vy = dPos.getY(i), vz = dPos.getZ(i);
    const angle = Math.atan2(vz, vx);
    const hemWeight = Math.max(0, 1.0 - vy / 0.72);
    const pleat = 1.0 + Math.sin(angle * 7.0) * 0.028 * hemWeight * hemWeight;
    dPos.setXYZ(i, vx * pleat * 1.02, vy, vz * pleat * 0.93);
  }
  dressGeo.computeVertexNormals();
  rig.dressGroup.add(makeMesh(dressGeo, mats.dressCream));

  const hemCap = new THREE.Mesh(new THREE.CircleGeometry(0.37, isLowEndMobile ? 18 : 24), mats.dressShadow);
  hemCap.rotation.x = Math.PI / 2;
  hemCap.position.y = 0.02;
  rig.dressGroup.add(hemCap);

  // Upper Torso & Neck
  rig.torso.position.set(0, 0.96, 0);
  rig.bodyRoot.add(rig.torso);

  const neckMesh = makeMesh(new THREE.CylinderGeometry(0.082, 0.095, 0.16, LIMB_SEGS), mats.skin);
  neckMesh.position.set(0, 0.12, 0);
  rig.torso.add(neckMesh);

  // 4B. Chestnut Hijab Neck Folds & Back Drape
  const hijabChestGroup = new THREE.Group();
  hijabChestGroup.position.set(0, 0.08, 0);
  rig.torso.add(hijabChestGroup);

  const foldSpecs = [
    { r: 0.188, tube: 0.044, y: 0.055, z: 0.015, tilt: 0.16, sx: 1.06, sy: 0.94 },
    { r: 0.208, tube: 0.048, y: 0.005, z: 0.032, tilt: 0.24, sx: 1.08, sy: 0.92 },
    { r: 0.222, tube: 0.046, y: -0.052, z: 0.045, tilt: 0.30, sx: 1.04, sy: 0.90 }
  ];
  foldSpecs.forEach((f, idx) => {
    const tGeo = new THREE.TorusGeometry(f.r, f.tube, FOLD_RAD, FOLD_TUB);
    const tp = tGeo.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const x = tp.getX(i), y = tp.getY(i), z = tp.getZ(i);
      tp.setZ(i, z + Math.sin(Math.atan2(y, x) * 4.0 + idx * 1.3) * 0.008);
    }
    tGeo.computeVertexNormals();
    const mesh = makeMesh(tGeo, mats.hijabChestnut);
    mesh.rotation.x = Math.PI / 2 + f.tilt;
    mesh.scale.set(f.sx, f.sy, 0.88);
    mesh.position.set(0, f.y, f.z);
    hijabChestGroup.add(mesh);
  });

  rig.hijabTail.position.set(0.06, 0.02, -0.22);
  hijabChestGroup.add(rig.hijabTail);

  const tailGeo = new THREE.PlaneGeometry(0.38, 0.86, isLowEndMobile ? 12 : 18, isLowEndMobile ? 16 : 24);
  const tPos = tailGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const u = tPos.getX(i), v = tPos.getY(i);
    const t = Math.max(0, Math.min(1, (0.43 - v) / 0.86));
    const widthFactor = 0.72 + 0.55 * Math.pow(t, 0.85);
    const x = u * widthFactor + Math.sin(t * Math.PI) * 0.04;
    const y = -t * 0.84;
    const z = -0.02 - t * 0.24 - Math.abs(u) * 0.18 + Math.sin(u * 14.0 + t * 2.5) * 0.016 * t;
    tPos.setXYZ(i, x, y, z);
  }
  tailGeo.computeVertexNormals();
  rig.hijabTail.add(makeMesh(tailGeo, mats.hijabChestnut));

  // 4C. Sculpted Chibi Head, Cat-Eye Sunglasses & Hijab Hood
  rig.head.position.set(0, 0.16, 0.01);
  rig.torso.add(rig.head);

  const headCenterY = 0.36;
  const faceGeo = new THREE.SphereGeometry(0.365, HEAD_W, HEAD_H);
  const fPos = faceGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    let x = fPos.getX(i), y = fPos.getY(i), z = fPos.getZ(i);
    if (y < 0.02 && y > -0.26) {
      const cheekFactor = Math.sin(((y + 0.26) / 0.28) * Math.PI);
      x *= 1.0 + 0.055 * cheekFactor;
      z *= 1.0 + 0.03 * cheekFactor;
    }
    if (y < -0.22) y = -0.22 + (y + 0.22) * 0.86;
    fPos.setXYZ(i, x * 1.02, y * 0.98, z * 0.97);
  }
  faceGeo.computeVertexNormals();
  const faceMesh = makeMesh(faceGeo, mats.faceSkin);
  faceMesh.rotation.y = -Math.PI / 2;
  faceMesh.position.set(0, headCenterY, 0.02);
  rig.head.add(faceMesh);

  // Designer Cat-Eye Sunglasses
  const sunglassesGroup = new THREE.Group();
  sunglassesGroup.position.set(0, headCenterY + 0.022, 0.406);
  rig.head.add(sunglassesGroup);

  function createCatEyePath(s) {
    const path = new THREE.Shape();
    path.moveTo(-0.104 * s, 0.056 * s);
    path.bezierCurveTo(-0.045 * s, 0.084 * s, 0.055 * s, 0.090 * s, 0.136 * s, 0.094 * s);
    path.bezierCurveTo(0.144 * s, 0.090 * s, 0.140 * s, 0.032 * s, 0.120 * s, -0.028 * s);
    path.bezierCurveTo(0.102 * s, -0.078 * s, 0.048 * s, -0.096 * s, -0.018 * s, -0.090 * s);
    path.bezierCurveTo(-0.074 * s, -0.084 * s, -0.106 * s, -0.044 * s, -0.112 * s, 0.010 * s);
    path.bezierCurveTo(-0.115 * s, 0.034 * s, -0.112 * s, 0.050 * s, -0.104 * s, 0.056 * s);
    return path;
  }

  const designerFrameShape = createCatEyePath(1.0);
  designerFrameShape.holes.push(createCatEyePath(0.835));

  const designerFrameGeo = new THREE.ExtrudeGeometry(designerFrameShape, {
    depth: 0.015,
    bevelEnabled: true,
    bevelSegments: isLowEndMobile ? 2 : 3,
    steps: 1,
    bevelSize: 0.006,
    bevelThickness: 0.006,
    curveSegments: isLowEndMobile ? 14 : 22
  });
  designerFrameGeo.translate(0, 0, -0.0075);

  const designerLensGeo = new THREE.ExtrudeGeometry(createCatEyePath(0.86), {
    depth: 0.005,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.002,
    bevelThickness: 0.003,
    curveSegments: isLowEndMobile ? 14 : 22
  });
  designerLensGeo.translate(0, 0, -0.0025);
  const lPos = designerLensGeo.attributes.position;
  const lUv = designerLensGeo.attributes.uv;
  for (let i = 0; i < lPos.count; i++) {
    lUv.setXY(
      i,
      Math.max(0, Math.min(1, (lPos.getX(i) + 0.12) / 0.26)),
      Math.max(0, Math.min(1, (lPos.getY(i) + 0.09) / 0.19))
    );
  }
  lUv.needsUpdate = true;

  function buildDesignerSide(side) {
    const sideGroup = new THREE.Group();
    sideGroup.position.set(side * 0.136, 0, -0.020);
    sideGroup.rotation.y = side * 0.19;

    const mirrorWrap = new THREE.Group();
    mirrorWrap.scale.x = side;
    sideGroup.add(mirrorWrap);

    mirrorWrap.add(makeMesh(designerFrameGeo, mats.sunglassFrame));
    const lensMesh = new THREE.Mesh(designerLensGeo, mats.sunglassLens);
    lensMesh.position.z = 0.002;
    mirrorWrap.add(lensMesh);

    const wingAccent = makeMesh(new THREE.BoxGeometry(0.032, 0.008, 0.006), mats.sunglassGold);
    wingAccent.position.set(0.114, 0.072, 0.013);
    wingAccent.rotation.z = 0.12;
    mirrorWrap.add(wingAccent);

    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.130, 0.064, 0.000),
      new THREE.Vector3(0.172, 0.060, -0.085),
      new THREE.Vector3(0.184, 0.044, -0.250)
    ]);
    const armGeo = new THREE.TubeGeometry(armCurve, 10, 0.012, 6, false);
    armGeo.scale(0.65, 1.35, 1.0);
    mirrorWrap.add(makeMesh(armGeo, mats.sunglassFrame));

    return sideGroup;
  }

  sunglassesGroup.add(buildDesignerSide(-1), buildDesignerSide(1));

  const lowerBridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.040, 0.022, -0.002),
    new THREE.Vector3(0.0, 0.032, 0.009),
    new THREE.Vector3(0.040, 0.022, -0.002)
  ]);
  sunglassesGroup.add(makeMesh(new THREE.TubeGeometry(lowerBridgeCurve, 10, 0.0075, 6, false), mats.sunglassGold));

  const topBrowBarCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.056, 0.062, -0.004),
    new THREE.Vector3(0.0, 0.070, 0.008),
    new THREE.Vector3(0.056, 0.062, -0.004)
  ]);
  sunglassesGroup.add(makeMesh(new THREE.TubeGeometry(topBrowBarCurve, 10, 0.0055, 6, false), mats.sunglassGold));

  // Open-front Hijab Hood
  function createHijabHoodGeometry(radius, openAngleRad, scaleX, scaleY, scaleZ, backBulge) {
    const geo = new THREE.SphereGeometry(radius, HEAD_W, HEAD_H, 0, Math.PI * 2, openAngleRad, Math.PI - openAngleRad);
    geo.rotateX(Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (z < 0) {
        const backFactor = Math.min(1.0, -z / radius);
        z -= backBulge * backFactor * backFactor;
        y += backBulge * 0.20 * backFactor;
      }
      if (z > 0.1 && y > 0.15) {
        const centerFactor = Math.max(0, 1.0 - Math.abs(x) / (radius * 0.85));
        y += 0.024 * centerFactor;
        z += 0.014 * centerFactor;
      }
      pos.setXYZ(i, x * scaleX, y * scaleY, z * scaleZ);
    }
    geo.computeVertexNormals();
    return geo;
  }

  const undercapMesh = makeMesh(createHijabHoodGeometry(0.412, 0.96, 1.02, 1.01, 0.98, 0.03), mats.undercapCream);
  undercapMesh.position.set(0, headCenterY + 0.02, 0.015);
  rig.head.add(undercapMesh);

  const outerHijabMesh = makeMesh(createHijabHoodGeometry(0.452, 1.14, 1.04, 1.05, 1.04, 0.13), mats.hijabChestnut);
  outerHijabMesh.position.set(0, headCenterY + 0.032, -0.022);
  rig.head.add(outerHijabMesh);

  const outerRimPts = [];
  for (let i = 0; i <= 24; i++) {
    const a = -Math.PI * 0.82 + (i / 24) * (Math.PI * 1.64);
    outerRimPts.push(new THREE.Vector3(
      0.422 * Math.sin(a),
      0.426 * Math.cos(a) + (Math.cos(a) > 0 ? 0.024 * Math.cos(a) : 0),
      0.155 + 0.06 * Math.cos(a)
    ));
  }
  const outerRimMesh = makeMesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outerRimPts), isLowEndMobile ? 24 : 32, 0.034, isLowEndMobile ? 10 : 12, false),
    mats.hijabChestnut
  );
  outerRimMesh.position.set(0, headCenterY + 0.024, -0.005);
  rig.head.add(outerRimMesh);

  // 4D. Wide-Cuffed Cream Sleeves & Sculpted Tan Hands
  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.208, 0.03, 0.0);
    rig.torso.add(shoulder);

    shoulder.add(makeMesh(new THREE.SphereGeometry(0.072, LIMB_SEGS, 10), mats.dressCream));
    const upperSleeve = makeMesh(new THREE.CylinderGeometry(0.066, 0.072, 0.22, LIMB_SEGS), mats.dressCream);
    upperSleeve.position.set(0, -0.11, 0);
    shoulder.add(upperSleeve);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.21, 0);
    shoulder.add(elbow);

    elbow.add(makeMesh(new THREE.SphereGeometry(0.070, LIMB_SEGS, 10), mats.dressCream));
    const lowerSleeve = makeMesh(new THREE.CylinderGeometry(0.068, 0.094, 0.22, LIMB_SEGS), mats.dressCream);
    lowerSleeve.position.set(0, -0.11, 0);
    elbow.add(lowerSleeve);

    const cuffInner = new THREE.Mesh(new THREE.CircleGeometry(0.088, LIMB_SEGS), mats.dressShadow);
    cuffInner.rotation.x = Math.PI / 2;
    cuffInner.position.set(0, -0.218, 0);
    elbow.add(cuffInner);

    const hand = new THREE.Group();
    hand.position.set(0, -0.22, 0);
    elbow.add(hand);

    const wrist = makeMesh(new THREE.CylinderGeometry(0.035, 0.039, 0.05, 10), mats.skin);
    wrist.position.set(0, -0.015, 0);
    hand.add(wrist);

    const palmGeo = new THREE.SphereGeometry(0.054, LIMB_SEGS, 10);
    palmGeo.scale(1.02, 1.05, 0.54);
    const palm = makeMesh(palmGeo, mats.skin);
    palm.position.set(0, -0.066, 0);
    hand.add(palm);

    const fSegs = isLowEndMobile ? 8 : 10;
    const fingerLengths = [0.056, 0.066, 0.060, 0.046];
    for (let f = 0; f < 4; f++) {
      const fx = -side * (0.035 - f * 0.023);
      const fl = fingerLengths[f];
      const fGroup = new THREE.Group();
      fGroup.position.set(fx, -0.104, 0.002);
      fGroup.rotation.z = -side * (0.09 - f * 0.06);

      const fCyl = makeMesh(new THREE.CylinderGeometry(0.011, 0.009, fl, fSegs), mats.skin);
      fCyl.position.y = -fl * 0.45;
      fGroup.add(fCyl);

      const fTip = makeMesh(new THREE.SphereGeometry(0.0094, fSegs, 8), mats.skin);
      fTip.position.y = -fl * 0.92;
      fGroup.add(fTip);
      hand.add(fGroup);
    }

    const thumbGroup = new THREE.Group();
    thumbGroup.position.set(-side * 0.050, -0.066, 0.012);
    thumbGroup.rotation.z = -side * 0.60;
    thumbGroup.rotation.x = 0.16;
    const tCyl = makeMesh(new THREE.CylinderGeometry(0.0125, 0.010, 0.046, fSegs), mats.skin);
    tCyl.position.y = -0.023;
    thumbGroup.add(tCyl);
    const tTip = makeMesh(new THREE.SphereGeometry(0.0102, fSegs, 8), mats.skin);
    tTip.position.y = -0.046;
    thumbGroup.add(tTip);
    hand.add(thumbGroup);

    return { shoulder, elbow, hand };
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  rig.leftShoulder = leftArm.shoulder; rig.leftElbow = leftArm.elbow; rig.leftHand = leftArm.hand;
  rig.rightShoulder = rightArm.shoulder; rig.rightElbow = rightArm.elbow; rig.rightHand = rightArm.hand;

  if (options.withRemote) {
    const remoteMat = new THREE.MeshStandardMaterial({ color: 0x121318, roughness: 0.25, metalness: 0.4 });
    remoteMat.userData.baseOpacity = 1.0;
    remoteMat.userData.baseTransparent = false;
    fadeableMats.push(remoteMat);
    const remote = makeMesh(new THREE.BoxGeometry(0.042, 0.02, 0.145), remoteMat);
    remote.position.set(0, -0.08, 0.045);
    remote.rotation.x = 0.25;
    rig.leftHand.add(remote);
  }

  // 4E. Cream Leggings & Mary-Jane Shoes (resting cleanly at y = 0)
  function buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.115, 0.24, 0.0);
    rig.bodyRoot.add(hip);

    const ankle = makeMesh(new THREE.CylinderGeometry(0.050, 0.044, 0.20, LIMB_SEGS), mats.dressCream);
    ankle.position.set(0, -0.10, 0);
    hip.add(ankle);

    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.205, 0.032);
    hip.add(shoeGroup);

    const shoeBodyGeo = new THREE.SphereGeometry(0.072, LIMB_SEGS, 10);
    shoeBodyGeo.scale(0.84, 0.48, 1.52);
    shoeGroup.add(makeMesh(shoeBodyGeo, mats.shoeCream));

    const soleGeo = new THREE.CylinderGeometry(0.058, 0.060, 0.016, LIMB_SEGS);
    soleGeo.scale(1.0, 1.0, 1.75);
    const sole = makeMesh(soleGeo, mats.shoeSole);
    sole.position.set(0, -0.026, 0);
    shoeGroup.add(sole);

    const strap = makeMesh(new THREE.TorusGeometry(0.054, 0.008, 8, LIMB_SEGS, Math.PI), mats.shoeCream);
    strap.position.set(0, 0.006, 0.005);
    shoeGroup.add(strap);

    return hip;
  }

  rig.leftHip = buildLeg(-1);
  rig.rightHip = buildLeg(1);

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

  rig.setOpacity = setOpacity;
  rig.HEIGHT = 1.88;
  return rig;
}

/**
 * Updates the Girl's pose/animation cleanly with zero per-frame object allocations.
 * Supports: 'idle' | 'walk' | 'greet' | 'hold_hands' | 'fly_hold' | 'ride' | 'handshake' | 'play' | 'hug' | 'blow' | 'seated_tv' | 'seated_startled'
 */
export function updateGirlAnimation(girlRig, action, t, dt, meteorProgress = 0.25) {
  const pose = girlRig._pose;
  pose.bodyY = 0; pose.bodyScaleY = 1; pose.bodyRotX = 0; pose.bodyRotY = 0; pose.bodyRotZ = 0;
  pose.torsoRotX = 0; pose.torsoRotY = 0; pose.torsoRotZ = 0;
  pose.dressRotX = 0; pose.dressRotZ = 0;
  pose.headRotX = 0; pose.headRotY = 0; pose.headRotZ = 0;
  pose.lShX = 0; pose.lShY = 0; pose.lShZ = -0.24; pose.lElX = -0.20; pose.lElZ = 0; pose.lHandX = 0; pose.lHandY = 0.45; pose.lHandZ = 0;
  pose.rShX = 0; pose.rShY = 0; pose.rShZ = 0.24; pose.rElX = -0.20; pose.rElZ = 0; pose.rHandX = 0; pose.rHandY = -0.45; pose.rHandZ = 0;
  pose.lHipX = 0; pose.lHipZ = 0; pose.rHipX = 0; pose.rHipZ = 0;

  if (action === 'seated_tv') {
    const breath = Math.sin(t * 2.1);
    pose.dressRotX = 0.04;
    pose.torsoRotX = 0.04 + meteorProgress * 0.06 + breath * 0.016;
    pose.torsoRotZ = Math.sin(t * 0.85) * 0.020;
    pose.headRotY = (0.5 - meteorProgress) * 0.20 + Math.sin(t * 0.9) * 0.03;
    pose.headRotX = -0.04 + (meteorProgress - 0.3) * 0.08;
    pose.headRotZ = Math.sin(t * 1.1) * 0.032;
    pose.lHipX = -1.22 + Math.sin(t * 1.4) * 0.03; pose.lHipZ = -0.15;
    pose.rHipX = -1.22 - Math.sin(t * 1.4 + 0.6) * 0.03; pose.rHipZ = 0.15;
    pose.lShX = -0.46; pose.lShZ = -0.14; pose.lElX = -0.82 + Math.sin(t * 1.8) * 0.04; pose.lElZ = 0.18; pose.lHandY = 0.35;
    pose.rShX = -0.36; pose.rShZ = 0.16; pose.rElX = -0.78; pose.rElZ = -0.26; pose.rHandY = -0.45;
  } else if (action === 'seated_startled') {
    const jolt = Math.sin(t * 18.0) * 0.032;
    pose.bodyY = 0.024 + Math.abs(Math.sin(t * 9.0)) * 0.010;
    pose.dressRotX = 0.02;
    pose.torsoRotX = -0.06 + jolt * 0.5;
    pose.torsoRotY = 0.18;
    pose.torsoRotZ = -0.04;
    pose.headRotY = 0.84 + Math.sin(t * 11.0) * 0.04;
    pose.headRotX = -0.08;
    pose.headRotZ = -0.06;
    pose.lHipX = -1.18; pose.lHipZ = -0.18;
    pose.rHipX = -1.18; pose.rHipZ = 0.18;
    pose.lShX = -0.84; pose.lShZ = -0.36; pose.lElX = -1.24; pose.lElZ = 0.28; pose.lHandY = 0.42;
    pose.rShX = -0.76; pose.rShZ = 0.38; pose.rElX = -1.18; pose.rElZ = -0.28; pose.rHandY = -0.42;
  } else if (action === 'hold_hands') {
    const breath = Math.sin(t * 2.2);
    pose.bodyY = breath * 0.008;
    pose.torsoRotX = 0.02;
    pose.headRotZ = -0.05;
    pose.headRotY = 0.12 + Math.sin(t * 1.1) * 0.04;
    pose.headRotX = -0.06;
    pose.lShZ = -0.22 - breath * 0.02; pose.lElX = -0.20;
    pose.rShZ = 1.44; pose.rShX = -0.34; pose.rElX = -0.32; pose.rElZ = 0.18; pose.rHandY = -0.25;
  } else if (action === 'fly_hold') {
    const bob = Math.sin(t * 4.6) * 0.018;
    const kick = Math.sin(t * 5.0);
    pose.bodyY = bob;
    pose.bodyRotX = 0.12;
    pose.torsoRotX = 0.16;
    pose.dressRotX = 0.10;
    pose.dressRotZ = Math.sin(t * 5.2) * 0.055;
    pose.headRotX = -0.14;
    pose.headRotY = 0.10;
    pose.headRotZ = -0.04;
    pose.lHipX = 0.24 + kick * 0.14;
    pose.rHipX = 0.24 - kick * 0.14;
    pose.lShZ = -1.14 + Math.sin(t * 4.0) * 0.10; pose.lShX = -0.36; pose.lElX = -0.46; pose.lHandY = 0.45;
    pose.rShZ = 1.44; pose.rShX = -0.32; pose.rElX = -0.32; pose.rElZ = 0.18; pose.rHandY = -0.25;
  } else if (action === 'ride') {
    const idleVib = Math.sin(t * 14.0) * 0.008;
    pose.bodyY = -0.18 + idleVib;
    pose.dressRotX = 0.14;
    pose.torsoRotX = 0.16;
    pose.headRotX = -0.06;
    pose.headRotY = 0.10;
    pose.headRotZ = Math.sin(t * 2.2) * 0.025;
    pose.lHipX = -1.05; pose.lHipZ = -0.14;
    pose.rHipX = -1.05; pose.rHipZ = 0.14;
    pose.lShX = -0.82; pose.lShZ = -0.16; pose.lElX = -0.68; pose.lElZ = 0.22; pose.lHandY = 0.45;
    pose.rShX = -0.82; pose.rShZ = 0.16; pose.rElX = -0.68; pose.rElZ = -0.22; pose.rHandY = -0.45;
  } else if (action === 'idle') {
    const breath = Math.sin(t * 2.0);
    pose.bodyY = breath * 0.008;
    pose.torsoRotX = breath * 0.015;
    pose.headRotZ = Math.sin(t * 1.1) * 0.032;
    pose.lShZ = -0.24 - breath * 0.02;
    pose.rShZ = 0.24 + breath * 0.02;
    pose.lElX = -0.18;
    pose.rElX = -0.18;
  } else if (action === 'blow') {
    const pulse = Math.sin(t * 6.5) * 0.015;
    pose.bodyY = -0.014;
    pose.torsoRotX = 0.24 + pulse;
    pose.dressRotX = 0.08;
    pose.headRotX = 0.14;
    pose.headRotY = -0.08;
    pose.headRotZ = Math.sin(t * 2.4) * 0.025;
    pose.lShX = -0.42; pose.lShZ = -0.14; pose.lElX = -0.78; pose.lElZ = 0.24; pose.lHandY = 0.85;
    pose.rShX = -0.42; pose.rShZ = 0.14; pose.rElX = -0.78; pose.rElZ = -0.24; pose.rHandY = -0.85;
  } else if (action === 'walk') {
    const phase = t * 6.2;
    const stride = Math.sin(phase);
    const bounce = Math.abs(Math.cos(phase));
    pose.bodyY = bounce * 0.036;
    pose.torsoRotY = -stride * 0.12;
    pose.torsoRotX = 0.04;
    pose.dressRotZ = stride * 0.06;
    pose.headRotZ = -stride * 0.035;
    pose.lHipX = stride * 0.52;
    pose.rHipX = -stride * 0.52;
    pose.lShX = -stride * 0.48; pose.lShZ = -0.25; pose.lElX = -0.32 - Math.max(0, stride) * 0.22; pose.lHandY = 0.42;
    pose.rShX = stride * 0.48; pose.rShZ = 0.25; pose.rElX = -0.32 - Math.max(0, -stride) * 0.22; pose.rHandY = -0.42;
  } else if (action === 'greet') {
    const sway = Math.sin(t * 2.4);
    const wave = Math.sin(t * 5.2);
    pose.bodyY = Math.abs(Math.sin(t * 2.4)) * 0.012;
    pose.torsoRotZ = sway * 0.035;
    pose.torsoRotY = sway * 0.05;
    pose.headRotZ = -0.05 + sway * 0.04;
    pose.headRotX = -0.03;
    pose.lShX = -0.62; pose.lShZ = -0.28; pose.lElX = -1.48; pose.lElZ = 0.22 + wave * 0.06; pose.lHandY = 0.35; pose.lHandZ = wave * 0.14;
    pose.rShX = -0.66; pose.rShZ = 0.32; pose.rElX = -1.42; pose.rElZ = -0.24 - wave * 0.08; pose.rHandY = -0.35; pose.rHandZ = -wave * 0.16;
  } else if (action === 'handshake') {
    const shake = Math.sin(t * 7.5);
    pose.bodyY = Math.sin(t * 3.75) * 0.01;
    pose.torsoRotX = 0.05; pose.torsoRotY = 0.10;
    pose.headRotX = 0.02 + shake * 0.025; pose.headRotZ = -0.05;
    pose.lShX = -0.78 + shake * 0.08; pose.lShZ = -0.16; pose.lElX = -0.58 + shake * 0.16; pose.lElZ = 0.12; pose.lHandX = 0.14; pose.lHandY = 1.45;
    pose.rShX = 0.04; pose.rShZ = 0.25; pose.rElX = -0.22; pose.rHandY = -0.45;
  } else if (action === 'play') {
    const clap = (Math.sin(t * 7.6) + 1) * 0.5;
    const bounce = Math.abs(Math.sin(t * 3.8));
    pose.bodyY = bounce * 0.048;
    pose.torsoRotZ = Math.sin(t * 3.8) * 0.06;
    pose.headRotZ = Math.sin(t * 3.8) * 0.09;
    pose.headRotX = -0.03 + bounce * 0.03;
    pose.lShX = -0.76; pose.lShZ = -0.20 - clap * 0.28; pose.lElX = -0.96; pose.lElZ = 0.44 - clap * 0.40; pose.lHandY = 1.15; pose.lHandZ = -clap * 0.14;
    pose.rShX = -0.76; pose.rShZ = 0.20 + clap * 0.28; pose.rElX = -0.96; pose.rElZ = -0.44 + clap * 0.40; pose.rHandY = -1.15; pose.rHandZ = clap * 0.14;
  } else if (action === 'hug') {
    const hugPhase = (Math.sin(t * 1.9 - Math.PI * 0.5) + 1) * 0.5;
    const sway = Math.sin(t * 2.2) * 0.05;
    pose.bodyY = Math.sin(t * 1.9) * 0.012;
    pose.torsoRotX = lerp(-0.04, 0.09, hugPhase);
    pose.torsoRotZ = sway;
    pose.headRotZ = -0.08 + sway * 1.4;
    pose.headRotX = lerp(-0.04, 0.06, hugPhase);
    pose.lShX = lerp(-0.62, -1.06, hugPhase); pose.lShZ = lerp(-0.82, -0.22, hugPhase);
    pose.lElX = lerp(-0.26, -0.92, hugPhase); pose.lElZ = lerp(-0.08, 0.46, hugPhase);
    pose.lHandY = lerp(0.55, 1.15, hugPhase);
    pose.rShX = lerp(-0.62, -1.06, hugPhase); pose.rShZ = lerp(0.82, 0.22, hugPhase);
    pose.rElX = lerp(-0.26, -0.92, hugPhase); pose.rElZ = lerp(0.08, -0.46, hugPhase);
    pose.rHandY = lerp(-0.55, -1.15, hugPhase);
  }

  if (action !== 'seated_tv' && action !== 'seated_startled') {
    pose.headRotY += girlRig.lookSmooth.x * 0.24;
    pose.headRotX += -girlRig.lookSmooth.y * 0.15;
  }

  const k = Math.min(1, dt * (action === 'seated_startled' ? 16.0 : 11.5));
  girlRig.bodyRoot.position.y = lerp(girlRig.bodyRoot.position.y, pose.bodyY, k);
  girlRig.bodyRoot.scale.y = lerp(girlRig.bodyRoot.scale.y, pose.bodyScaleY, k);
  girlRig.bodyRoot.rotation.x = lerp(girlRig.bodyRoot.rotation.x, pose.bodyRotX, k);
  girlRig.bodyRoot.rotation.z = lerp(girlRig.bodyRoot.rotation.z, pose.bodyRotZ, k);
  girlRig.bodyRoot.rotation.y = lerpAngle(girlRig.bodyRoot.rotation.y, 0, k);

  girlRig.torso.rotation.x = lerp(girlRig.torso.rotation.x, pose.torsoRotX, k);
  girlRig.torso.rotation.y = lerp(girlRig.torso.rotation.y, pose.torsoRotY, k);
  girlRig.torso.rotation.z = lerp(girlRig.torso.rotation.z, pose.torsoRotZ, k);

  girlRig.dressGroup.rotation.x = lerp(girlRig.dressGroup.rotation.x, pose.dressRotX, k);
  girlRig.dressGroup.rotation.z = lerp(girlRig.dressGroup.rotation.z, pose.dressRotZ, k);

  girlRig.head.rotation.x = lerp(girlRig.head.rotation.x, pose.headRotX, k);
  girlRig.head.rotation.y = lerp(girlRig.head.rotation.y, pose.headRotY, k);
  girlRig.head.rotation.z = lerp(girlRig.head.rotation.z, pose.headRotZ, k);

  girlRig.leftShoulder.rotation.x = lerp(girlRig.leftShoulder.rotation.x, pose.lShX, k);
  girlRig.leftShoulder.rotation.y = lerp(girlRig.leftShoulder.rotation.y, pose.lShY, k);
  girlRig.leftShoulder.rotation.z = lerp(girlRig.leftShoulder.rotation.z, pose.lShZ, k);
  girlRig.leftElbow.rotation.x = lerp(girlRig.leftElbow.rotation.x, pose.lElX, k);
  girlRig.leftElbow.rotation.z = lerp(girlRig.leftElbow.rotation.z, pose.lElZ, k);
  girlRig.leftHand.rotation.x = lerp(girlRig.leftHand.rotation.x, pose.lHandX, k);
  girlRig.leftHand.rotation.y = lerp(girlRig.leftHand.rotation.y, pose.lHandY, k);
  girlRig.leftHand.rotation.z = lerp(girlRig.leftHand.rotation.z, pose.lHandZ, k);

  girlRig.rightShoulder.rotation.x = lerp(girlRig.rightShoulder.rotation.x, pose.rShX, k);
  girlRig.rightShoulder.rotation.y = lerp(girlRig.rightShoulder.rotation.y, pose.rShY, k);
  girlRig.rightShoulder.rotation.z = lerp(girlRig.rightShoulder.rotation.z, pose.rShZ, k);
  girlRig.rightElbow.rotation.x = lerp(girlRig.rightElbow.rotation.x, pose.rElX, k);
  girlRig.rightElbow.rotation.z = lerp(girlRig.rightElbow.rotation.z, pose.rElZ, k);
  girlRig.rightHand.rotation.x = lerp(girlRig.rightHand.rotation.x, pose.rHandX, k);
  girlRig.rightHand.rotation.y = lerp(girlRig.rightHand.rotation.y, pose.rHandY, k);
  girlRig.rightHand.rotation.z = lerp(girlRig.rightHand.rotation.z, pose.rHandZ, k);

  girlRig.leftHip.rotation.x = lerp(girlRig.leftHip.rotation.x, pose.lHipX, k);
  girlRig.leftHip.rotation.z = lerp(girlRig.leftHip.rotation.z, pose.lHipZ, k);
  girlRig.rightHip.rotation.x = lerp(girlRig.rightHip.rotation.x, pose.rHipX, k);
  girlRig.rightHip.rotation.z = lerp(girlRig.rightHip.rotation.z, pose.rHipZ, k);

  if (action === 'fly_hold') {
    girlRig.hijabTail.rotation.x = 0.18 + Math.sin(t * 6.5) * 0.085;
    girlRig.hijabTail.rotation.z = Math.sin(t * 5.0) * 0.065;
  } else {
    girlRig.hijabTail.rotation.x = 0.06 + Math.max(0, pose.bodyRotX) * 0.7 + Math.sin(t * 2.6) * 0.03;
    girlRig.hijabTail.rotation.z = Math.sin(t * 2.1) * 0.035;
  }
}
