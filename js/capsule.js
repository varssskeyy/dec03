import * as THREE from 'three';

function quinticSmoothstep(edge0, edge1, x) {
  const t = Math.max(0.0, Math.min(1.0, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

function createContactShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(6, 5, 4, 0.72)');
  g.addColorStop(0.45, 'rgba(8, 6, 4, 0.42)');
  g.addColorStop(0.8, 'rgba(8, 6, 4, 0.12)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSphericalLunePatchGeometry(rInner, rOuter, zAngleStart, zAngleEnd, alphaStart, alphaEnd, zSteps, alphaSteps) {
  const positions = [];
  const normals = [];
  const indices = [];

  function lunePt(r, zAng, alpha) {
    const sinZ = Math.sin(zAng);
    const cosZ = Math.cos(zAng);
    const sinA = Math.sin(alpha);
    const cosA = Math.cos(alpha);
    return [r * sinZ * sinA, r * sinZ * cosA, r * cosZ];
  }

  function addQuad(p0, p1, p2, p3, n0, n1, n2, n3) {
    const base = positions.length / 3;
    positions.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2],
      p3[0], p3[1], p3[2]
    );
    normals.push(
      n0[0], n0[1], n0[2],
      n1[0], n1[1], n1[2],
      n2[0], n2[1], n2[2],
      n3[0], n3[1], n3[2]
    );
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  function faceNormal(p0, p1, p2) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1.0;
    return [nx / len, ny / len, nz / len];
  }

  for (let iz = 0; iz < zSteps; iz++) {
    const z0 = zAngleStart + (iz / zSteps) * (zAngleEnd - zAngleStart);
    const z1 = zAngleStart + ((iz + 1) / zSteps) * (zAngleEnd - zAngleStart);

    for (let ia = 0; ia < alphaSteps; ia++) {
      const a0 = alphaStart + (ia / alphaSteps) * (alphaEnd - alphaStart);
      const a1 = alphaStart + ((ia + 1) / alphaSteps) * (alphaEnd - alphaStart);

      const op00 = lunePt(rOuter, z0, a0);
      const op10 = lunePt(rOuter, z1, a0);
      const op11 = lunePt(rOuter, z1, a1);
      const op01 = lunePt(rOuter, z0, a1);

      const on00 = lunePt(1.0, z0, a0);
      const on10 = lunePt(1.0, z1, a0);
      const on11 = lunePt(1.0, z1, a1);
      const on01 = lunePt(1.0, z0, a1);

      addQuad(op00, op10, op11, op01, on00, on10, on11, on01);

      const ip00 = lunePt(rInner, z0, a0);
      const ip10 = lunePt(rInner, z1, a0);
      const ip11 = lunePt(rInner, z1, a1);
      const ip01 = lunePt(rInner, z0, a1);

      const in00 = [-on00[0], -on00[1], -on00[2]];
      const in10 = [-on10[0], -on10[1], -on10[2]];
      const in11 = [-on11[0], -on11[1], -on11[2]];
      const in01 = [-on01[0], -on01[1], -on01[2]];

      addQuad(ip00, ip01, ip11, ip10, in00, in01, in11, in10);
    }
  }

  for (let iz = 0; iz < zSteps; iz++) {
    const z0 = zAngleStart + (iz / zSteps) * (zAngleEnd - zAngleStart);
    const z1 = zAngleStart + ((iz + 1) / zSteps) * (zAngleEnd - zAngleStart);

    const s_i0 = lunePt(rInner, z0, alphaStart);
    const s_i1 = lunePt(rInner, z1, alphaStart);
    const s_o1 = lunePt(rOuter, z1, alphaStart);
    const s_o0 = lunePt(rOuter, z0, alphaStart);
    const nStart = faceNormal(s_i0, s_i1, s_o1);
    addQuad(s_i0, s_i1, s_o1, s_o0, nStart, nStart, nStart, nStart);

    const e_o0 = lunePt(rOuter, z0, alphaEnd);
    const e_o1 = lunePt(rOuter, z1, alphaEnd);
    const e_i1 = lunePt(rInner, z1, alphaEnd);
    const e_i0 = lunePt(rInner, z0, alphaEnd);
    const nEnd = faceNormal(e_o0, e_o1, e_i1);
    addQuad(e_o0, e_o1, e_i1, e_i0, nEnd, nEnd, nEnd, nEnd);
  }

  for (let ia = 0; ia < alphaSteps; ia++) {
    const a0 = alphaStart + (ia / alphaSteps) * (alphaEnd - alphaStart);
    const a1 = alphaStart + ((ia + 1) / alphaSteps) * (alphaEnd - alphaStart);

    const f_o0 = lunePt(rOuter, zAngleStart, a0);
    const f_o1 = lunePt(rOuter, zAngleStart, a1);
    const f_i1 = lunePt(rInner, zAngleStart, a1);
    const f_i0 = lunePt(rInner, zAngleStart, a0);
    const nFront = faceNormal(f_o0, f_o1, f_i1);
    addQuad(f_o0, f_o1, f_i1, f_i0, nFront, nFront, nFront, nFront);

    const b_i0 = lunePt(rInner, zAngleEnd, a0);
    const b_i1 = lunePt(rInner, zAngleEnd, a1);
    const b_o1 = lunePt(rOuter, zAngleEnd, a1);
    const b_o0 = lunePt(rOuter, zAngleEnd, a0);
    const nBack = faceNormal(b_i0, b_i1, b_o1);
    addQuad(b_i0, b_i1, b_o1, b_o0, nBack, nBack, nBack, nBack);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds the 3D Mechanical Capsule Sphere upgraded to Three.js r160
 * with mobile-optimized lune patch counts and lightweight radial contact shadow.
 */
export function createMechanicalCapsule({ isLowEndMobile = false } = {}) {
  const zStepsMain = isLowEndMobile ? 18 : 26;
  const aStepsMain = isLowEndMobile ? 10 : 18;
  const zStepsShell = isLowEndMobile ? 18 : 24;
  const aStepsShell = isLowEndMobile ? 10 : 12;
  const cylSegs = isLowEndMobile ? 16 : 24;

  const sharedUniforms = {
    uOpenAmount: { value: 0.0 },
    uSpecScale: { value: 1.25 },
    uCraterTint: { value: 1.0 },
    uReentryHeat: { value: 0.0 },
    uTime: { value: 0.0 },
    uGlitch: { value: 0.0 },
    uOpacity: { value: 1.0 },
    uKeyLight: { value: new THREE.Vector3(-0.48, 0.74, 0.46).normalize() },
    uFillLight: { value: new THREE.Vector3(0.65, 0.35, -0.66).normalize() },
    uRimLight: { value: new THREE.Vector3(0.15, -0.75, 0.64).normalize() }
  };

  function createPodMetallicMaterial(surfaceType) {
    return new THREE.ShaderMaterial({
      transparent: false,
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        varying vec3 vWorldNormal;
        varying vec3 vLocalNormal;
        uniform float uTime;
        uniform float uGlitch;

        float vHash(float n) {
          return fract(sin(n) * 43758.5453123);
        }

        void main() {
          vLocalPos = position;
          vLocalNormal = normalize(normal);
          vec3 displaced = position;
          if (uGlitch > 0.001) {
            float band = floor(position.y * 12.0 + uTime * 36.0);
            float jitter = (vHash(band + floor(uTime * 28.0)) - 0.5) * 2.0;
            float spike = step(0.45, vHash(band * 1.7 + floor(uTime * 19.0)));
            displaced.x += jitter * (0.28 + 0.55 * spike) * uGlitch;
            displaced.z += (vHash(band * 2.3 + 5.0) - 0.5) * 0.24 * uGlitch;
          }
          vec4 wp = modelMatrix * vec4(displaced, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        varying vec3 vWorldNormal;
        varying vec3 vLocalNormal;

        uniform float uSurfaceType;
        uniform float uOpenAmount;
        uniform float uSpecScale;
        uniform float uCraterTint;
        uniform float uReentryHeat;
        uniform float uTime;
        uniform float uGlitch;
        uniform float uOpacity;
        uniform vec3 uKeyLight;
        uniform vec3 uFillLight;
        uniform vec3 uRimLight;

        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        float fastNoise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x),
                mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
                mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }

        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);

          if (uSurfaceType > 1.5) {
            float d = max(0.0, dot(N, uKeyLight));
            gl_FragColor = vec4(vec3(0.03, 0.035, 0.045) * (0.4 + 0.6 * d), uOpacity);
            return;
          }

          float closedStyle = clamp((1.0 - uOpenAmount * 0.75) * (0.45 + 0.55 * uCraterTint), 0.0, 1.0);
          vec3 baseAlbedo;
          float roughness;
          float specStrength;
          bool isInnerCavity = (dot(vLocalPos, vLocalNormal) < -0.15) && (length(vLocalPos) > 1.5);

          if (uSurfaceType < 0.5) {
            vec3 gunmetalSlate = vec3(0.28, 0.31, 0.38);
            vec3 darkSteel = vec3(0.22, 0.25, 0.33);
            baseAlbedo = mix(gunmetalSlate, darkSteel, closedStyle * 0.55);
            float fineGrain = fastNoise(vLocalPos * 16.0);
            baseAlbedo *= (0.94 + 0.12 * fineGrain);
            if (isInnerCavity) {
              float cavityAO = smoothstep(-2.4, 0.6, vWorldPos.y);
              baseAlbedo *= (0.72 + 0.28 * cavityAO);
              roughness = 22.0;
              specStrength = 0.70 * uSpecScale;
            } else {
              roughness = 34.0;
              specStrength = 0.68 * uSpecScale;
            }
          } else {
            vec3 studioDarkTrim = vec3(0.08, 0.09, 0.12);
            vec3 animeDarkTrim  = vec3(0.12, 0.13, 0.21);
            baseAlbedo = mix(studioDarkTrim, animeDarkTrim, closedStyle * 0.70);
            roughness = 20.0;
            specStrength = 0.32 * uSpecScale;
          }

          float diffKey  = max(0.0, dot(N, uKeyLight));
          float diffFill = max(0.0, dot(N, uFillLight));
          float diffRim  = max(0.0, dot(N, uRimLight));

          vec3 H_key  = normalize(uKeyLight + V);
          vec3 H_fill = normalize(uFillLight + V);
          float specKey  = pow(max(0.0, dot(N, H_key)), roughness) * specStrength;
          float specFill = pow(max(0.0, dot(N, H_fill)), roughness * 0.7) * specStrength * 0.35;

          float crescentHighlight = smoothstep(0.78, 0.90, dot(N, normalize(vec3(-0.55, 0.62, 0.56)))) * closedStyle * 0.24;
          if (uSurfaceType > 0.5) crescentHighlight *= 0.2;

          float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.8);
          vec3 rimTint = mix(vec3(0.40, 0.48, 0.62), vec3(0.32, 0.44, 0.75), closedStyle);

          vec3 color = baseAlbedo * (0.28 + diffKey * 0.92 + diffFill * 0.38 + diffRim * 0.20)
                     + vec3(0.90, 0.94, 1.0) * (specKey + specFill + crescentHighlight)
                     + rimTint * fresnel * 0.18;

          // Fiery amber atmospheric entry heat concentrated only on thin leading Fresnel rim & panel seams
          float rimThin = pow(1.0 - max(dot(N, V), 0.0), 4.6);
          float seamHeat = uSurfaceType > 0.5 ? 0.55 : 0.12;
          float leadMask = smoothstep(-0.2, 0.8, dot(N, normalize(vec3(0.55, -0.35, 0.35))));
          color += vec3(1.65, 0.58, 0.10) * (rimThin * (0.45 + 0.85 * leadMask) + seamHeat * 0.32) * uReentryHeat;

          float outAlpha = uOpacity;

          // Sci-fi digital holographic stealth cloak glitch (Stage 6)
          if (uGlitch > 0.001) {
            float scan = 0.5 + 0.5 * sin(vLocalPos.y * 34.0 - uTime * 52.0);
            float bar = step(0.62, fract(vLocalPos.y * 4.5 + floor(uTime * 22.0) * 0.37));
            float wire = pow(fresnel, 0.85);
            vec3 holoCol = mix(vec3(0.15, 0.95, 1.25), vec3(1.15, 0.28, 1.25), scan);
            holoCol = mix(holoCol, vec3(1.4, 1.45, 1.55), bar * 0.72);
            color = mix(color, holoCol * (0.85 + 1.15 * wire), clamp(uGlitch * 1.1, 0.0, 1.0));
            float dropout = mix(1.0, 0.35 + 0.65 * scan, uGlitch);
            outAlpha *= dropout;
          }

          if (outAlpha <= 0.004) discard;
          gl_FragColor = vec4(color, outAlpha);
        }
      `,
      uniforms: {
        uSurfaceType: { value: surfaceType },
        uOpenAmount: sharedUniforms.uOpenAmount,
        uSpecScale: sharedUniforms.uSpecScale,
        uCraterTint: sharedUniforms.uCraterTint,
        uReentryHeat: sharedUniforms.uReentryHeat,
        uTime: sharedUniforms.uTime,
        uGlitch: sharedUniforms.uGlitch,
        uOpacity: sharedUniforms.uOpacity,
        uKeyLight: sharedUniforms.uKeyLight,
        uFillLight: sharedUniforms.uFillLight,
        uRimLight: sharedUniforms.uRimLight
      }
    });
  }

  const podMetalMat = createPodMetallicMaterial(0.0);
  const podDarkTrimMat = createPodMetallicMaterial(1.0);
  const podCavityDarkMat = createPodMetallicMaterial(2.0);

  const group = new THREE.Group();
  const podMesh = (geo, mat) => new THREE.Mesh(geo, mat);

  // Lower Hemisphere Base Bowl
  const lowerBowlGroup = new THREE.Group();
  group.add(lowerBowlGroup);

  lowerBowlGroup.add(podMesh(createSphericalLunePatchGeometry(
    2.14, 2.50,
    0.24, Math.PI - 0.25,
    Math.PI * 0.495, Math.PI * 1.505,
    zStepsMain, aStepsMain
  ), podMetalMat));

  lowerBowlGroup.add(podMesh(createSphericalLunePatchGeometry(
    2.15, 2.525,
    0.24, Math.PI - 0.25,
    -Math.PI * 0.545, -Math.PI * 0.492,
    zStepsMain, 3
  ), podDarkTrimMat));

  lowerBowlGroup.add(podMesh(createSphericalLunePatchGeometry(
    2.15, 2.525,
    0.24, Math.PI - 0.25,
    Math.PI * 0.492, Math.PI * 0.545,
    zStepsMain, 3
  ), podDarkTrimMat));

  for (const sideSign of [1, -1]) {
    lowerBowlGroup.add(podMesh(createSphericalLunePatchGeometry(
      2.46, 2.522,
      0.24, Math.PI - 0.25,
      sideSign > 0 ? 1.88 : (-1.88 - 0.085),
      sideSign > 0 ? (1.88 + 0.085) : -1.88,
      zStepsMain, 3
    ), podDarkTrimMat));

    lowerBowlGroup.add(podMesh(createSphericalLunePatchGeometry(
      2.46, 2.524,
      0.24, 0.42,
      sideSign > 0 ? 1.54 : -1.92,
      sideSign > 0 ? 1.92 : -1.54,
      6, 4
    ), podDarkTrimMat));
  }

  // Front Hinge Hub Boss (+Z)
  const frontHubGroup = new THREE.Group();
  group.add(frontHubGroup);

  frontHubGroup.add(podMesh(createSphericalLunePatchGeometry(
    2.16, 2.53,
    0.20, 0.275,
    -Math.PI, Math.PI,
    5, cylSegs
  ), podDarkTrimMat));

  const frontBossCyl = podMesh(new THREE.CylinderGeometry(0.51, 0.53, 0.46, cylSegs), podMetalMat);
  frontBossCyl.rotation.x = Math.PI * 0.5;
  frontBossCyl.position.z = 2.27;
  frontHubGroup.add(frontBossCyl);

  frontHubGroup.add(podMesh(
    createSphericalLunePatchGeometry(2.10, 2.50, 0.001, 0.205, -Math.PI, Math.PI, 5, cylSegs),
    podMetalMat
  ));

  const frontPinhole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.48, 14),
    podCavityDarkMat
  );
  frontPinhole.rotation.x = Math.PI * 0.5;
  frontPinhole.position.z = 2.26;
  frontHubGroup.add(frontPinhole);

  // Back Stepped Cylindrical Hinge Drum (-Z)
  const backHubGroup = new THREE.Group();
  group.add(backHubGroup);

  backHubGroup.add(podMesh(createSphericalLunePatchGeometry(
    2.16, 2.525,
    Math.PI - 0.275, Math.PI - 0.21,
    -Math.PI, Math.PI,
    5, cylSegs
  ), podDarkTrimMat));

  const backInnerDisc = podMesh(new THREE.CylinderGeometry(0.54, 0.54, 0.14, cylSegs), podMetalMat);
  backInnerDisc.rotation.x = Math.PI * 0.5;
  backInnerDisc.position.z = -2.12;
  backHubGroup.add(backInnerDisc);

  for (let rIdx = 0; rIdx < 5; rIdx++) {
    const ringZ = -2.21 - rIdx * 0.095;
    const ringRad = 0.55 - rIdx * 0.032;

    const ringTorus = podMesh(new THREE.TorusGeometry(ringRad - 0.03, 0.038, 12, cylSegs), podMetalMat);
    ringTorus.position.z = ringZ;
    backHubGroup.add(ringTorus);

    const ringGroove = podMesh(new THREE.CylinderGeometry(ringRad - 0.045, ringRad - 0.045, 0.09, cylSegs), podDarkTrimMat);
    ringGroove.rotation.x = Math.PI * 0.5;
    ringGroove.position.z = ringZ;
    backHubGroup.add(ringGroove);
  }

  const backPinhole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.052, 0.65, 14),
    podCavityDarkMat
  );
  backPinhole.rotation.x = Math.PI * 0.5;
  backPinhole.position.z = -2.35;
  backHubGroup.add(backPinhole);

  // 2 x 4 Nested Telescoping Spherical Lune Visor Shells
  const DEG = Math.PI / 180.0;
  const luneLayerSpecs = [
    { rIn: 2.385, rOut: 2.455, aMinDeg: 65.5, aMaxDeg: 90.5, openDeltaDeg: 13.5, staggerStart: 0.18, staggerEnd: 0.92, hasRibBorder: true, isInnerMost: false },
    { rIn: 2.312, rOut: 2.382, aMinDeg: 43.5, aMaxDeg: 71.0, openDeltaDeg: 28.5, staggerStart: 0.12, staggerEnd: 0.95, hasRibBorder: true, isInnerMost: false },
    { rIn: 2.238, rOut: 2.308, aMinDeg: 21.5, aMaxDeg: 49.0, openDeltaDeg: 43.5, staggerStart: 0.06, staggerEnd: 0.98, hasRibBorder: true, isInnerMost: false },
    { rIn: 2.162, rOut: 2.234, aMinDeg: 0.0, aMaxDeg: 27.5, openDeltaDeg: 57.5, staggerStart: 0.00, staggerEnd: 1.00, hasRibBorder: false, isInnerMost: true }
  ];

  const telescopingPivots = [];
  const upVec = new THREE.Vector3(0, 1, 0);
  const lipNormalTmp = new THREE.Vector3();

  for (const side of [-1, 1]) {
    for (let idx = 0; idx < luneLayerSpecs.length; idx++) {
      const spec = luneLayerSpecs[idx];
      const pivotGroup = new THREE.Group();
      group.add(pivotGroup);

      const aStart = side > 0 ? (spec.aMinDeg * DEG) : (-spec.aMaxDeg * DEG);
      const aEnd = side > 0 ? (spec.aMaxDeg * DEG) : (-spec.aMinDeg * DEG);

      pivotGroup.add(podMesh(createSphericalLunePatchGeometry(
        spec.rIn, spec.rOut,
        0.255, Math.PI - 0.265,
        aStart, aEnd,
        zStepsShell, aStepsShell
      ), podMetalMat));

      if (spec.hasRibBorder) {
        const ribEdgeDeg = spec.aMinDeg;
        const ribWidthDeg = 2.4;
        const rA0 = side > 0 ? (ribEdgeDeg * DEG) : (-(ribEdgeDeg + ribWidthDeg) * DEG);
        const rA1 = side > 0 ? ((ribEdgeDeg + ribWidthDeg) * DEG) : (-ribEdgeDeg * DEG);

        pivotGroup.add(podMesh(createSphericalLunePatchGeometry(
          spec.rIn + 0.01, spec.rOut + 0.018,
          0.255, Math.PI - 0.265,
          rA0, rA1,
          zStepsShell, 2
        ), podDarkTrimMat));
      }

      if (spec.isInnerMost) {
        const seamA0 = side > 0 ? 0.0 : (-0.65 * DEG);
        const seamA1 = side > 0 ? (0.65 * DEG) : 0.0;
        pivotGroup.add(podMesh(createSphericalLunePatchGeometry(
          spec.rIn, spec.rOut + 0.004,
          0.255, Math.PI - 0.265,
          seamA0, seamA1,
          zStepsShell, 2
        ), podDarkTrimMat));

        const tabA0 = side > 0 ? (0.0 * DEG) : (-4.2 * DEG);
        const tabA1 = side > 0 ? (4.2 * DEG) : (0.0 * DEG);
        pivotGroup.add(podMesh(createSphericalLunePatchGeometry(
          spec.rIn - 0.032, spec.rOut + 0.022,
          1.30, 1.84,
          tabA0, tabA1,
          8, 3
        ), podMetalMat));

        const dimpleZAngles = [1.41, 1.57, 1.73];
        const dimpleAlpha = side * (1.8 * DEG);
        const dimpleR = 0.5 * (spec.rIn + spec.rOut);

        for (let dIdx = 0; dIdx < 3; dIdx++) {
          const zAng = dimpleZAngles[dIdx];
          const sinZ = Math.sin(zAng);
          const cosZ = Math.cos(zAng);
          const sinA = Math.sin(dimpleAlpha);
          const cosA = Math.cos(dimpleAlpha);

          const dimpleGroup = new THREE.Group();
          dimpleGroup.position.set(dimpleR * sinZ * sinA, dimpleR * sinZ * cosA, dimpleR * cosZ);

          lipNormalTmp.set(-side * cosA, sinA, 0).normalize();
          dimpleGroup.quaternion.setFromUnitVectors(upVec, lipNormalTmp);

          dimpleGroup.add(new THREE.Mesh(
            new THREE.CylinderGeometry(0.052, 0.052, 0.026, 14),
            podDarkTrimMat
          ));
          dimpleGroup.add(new THREE.Mesh(
            new THREE.CylinderGeometry(0.040, 0.040, 0.030, 14),
            podMetalMat
          ));
          pivotGroup.add(dimpleGroup);
        }

        const slotAlphasDeg = [7.5, 14.5, 21.5];
        for (let sIdx = 0; sIdx < 3; sIdx++) {
          const sA0 = side > 0 ? (slotAlphasDeg[sIdx] * DEG) : (-(slotAlphasDeg[sIdx] + 3.2) * DEG);
          const sA1 = side > 0 ? ((slotAlphasDeg[sIdx] + 3.2) * DEG) : (-slotAlphasDeg[sIdx] * DEG);
          pivotGroup.add(new THREE.Mesh(createSphericalLunePatchGeometry(
            spec.rIn - 0.012, spec.rIn + 0.025,
            0.46, 0.76,
            sA0, sA1,
            5, 2
          ), podCavityDarkMat));
        }
      }

      telescopingPivots.push({
        group: pivotGroup,
        side,
        openDeltaRad: spec.openDeltaDeg * DEG,
        staggerStart: spec.staggerStart,
        staggerEnd: spec.staggerEnd
      });
    }
  }

  // Lightweight radial dark contact shadow under capsule (replaces shadowMap)
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    opacity: 0.75,
    depthWrite: false
  });
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 5.8),
    contactShadowMat
  );
  contactShadow.rotation.x = -Math.PI * 0.39;
  contactShadow.visible = false;

  // Holographic stealth shimmer pulse shell (only visible during Stage 6 glitch cloak)
  const cloakPulseMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uIntensity: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vW;
      uniform float uTime;
      uniform float uIntensity;
      void main() {
        vec3 V = normalize(cameraPosition - vW);
        float rim = pow(1.0 - max(dot(normalize(vN), V), 0.0), 1.8);
        float bands = 0.5 + 0.5 * sin(vW.y * 28.0 - uTime * 32.0);
        vec3 col = mix(vec3(0.2, 0.95, 1.35), vec3(1.1, 0.35, 1.35), bands);
        float a = rim * uIntensity * (0.65 + 0.35 * bands);
        gl_FragColor = vec4(col * a, a);
      }
    `
  });
  const cloakPulseMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.68, isLowEndMobile ? 16 : 24, isLowEndMobile ? 12 : 18),
    cloakPulseMat
  );
  cloakPulseMesh.visible = false;
  group.add(cloakPulseMesh);

  let podOpenAmount = 0.0;
  function applyOpeningPose(openProgress) {
    podOpenAmount = Math.max(0.0, Math.min(1.0, openProgress));
    sharedUniforms.uOpenAmount.value = podOpenAmount;

    for (let i = 0; i < telescopingPivots.length; i++) {
      const item = telescopingPivots[i];
      const localT = quinticSmoothstep(item.staggerStart, item.staggerEnd, podOpenAmount);
      item.group.rotation.z = -item.side * item.openDeltaRad * localT;
    }

    const actuatorPulse = Math.sin(podOpenAmount * Math.PI);
    backHubGroup.position.z = -0.04 * actuatorPulse;
    frontHubGroup.position.z = 0.025 * actuatorPulse;
  }

  function setReentryHeat(heat) {
    sharedUniforms.uReentryHeat.value = Math.max(0, Math.min(1.5, heat));
  }

  function setCloakGlitch(glitchAmount, opacity, timeSec, pulseStrength = 0) {
    const g = Math.max(0, Math.min(1, glitchAmount));
    const o = Math.max(0, Math.min(1, opacity));
    const isTransparent = g > 0.001 || o < 0.999;
    sharedUniforms.uGlitch.value = g;
    sharedUniforms.uOpacity.value = o;
    sharedUniforms.uTime.value = timeSec;
    podMetalMat.transparent = isTransparent;
    podDarkTrimMat.transparent = isTransparent;
    podCavityDarkMat.transparent = isTransparent;
    contactShadowMat.opacity = 0.75 * o;

    if (pulseStrength > 0.005) {
      cloakPulseMesh.visible = true;
      cloakPulseMat.uniforms.uTime.value = timeSec;
      cloakPulseMat.uniforms.uIntensity.value = pulseStrength;
      const pScale = 1.0 + (1.0 - o) * 0.22;
      cloakPulseMesh.scale.setScalar(pScale);
    } else {
      cloakPulseMesh.visible = false;
    }
  }

  return {
    group,
    root: group,
    contactShadow,
    applyOpeningPose,
    setReentryHeat,
    setCloakGlitch,
    getOpenAmount: () => podOpenAmount,
    RADIUS: 2.50
  };
}
