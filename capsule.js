// Standalone 3D Mechanical Capsule Sphere module (Three.js r128+ compatible)
// Extracted from ball.html without external DOM or global dependencies.

export function createCapsule(THREE) {
  if (!THREE) {
    throw new Error('createCapsule(THREE) requires a Three.js instance.');
  }

  // ==========================================================================
  // 1. SHARED SHADER UNIFORMS & CUSTOM METALLIC MATERIALS
  // ==========================================================================
  const podSharedUniforms = {
    uOpenAmount: { value: 0.0 },
    uSpecScale: { value: 1.25 },
    uCraterTint: { value: 1.0 },
    uKeyLight: { value: new THREE.Vector3(-0.48, 0.74, 0.46).normalize() },
    uFillLight: { value: new THREE.Vector3(0.65, 0.35, -0.66).normalize() },
    uRimLight: { value: new THREE.Vector3(0.15, -0.75, 0.64).normalize() }
  };

  function createPodMetallicMaterial(surfaceType) {
    // surfaceType:
    // 0.0 = Main Brushed Metallic Shell (with automatic inner-cavity criss-cross scratch scoring)
    // 1.0 = Dark Charcoal / Deep Slate Trim & Rib Channels
    // 2.0 = Deep Pinhole / Vent Slot Interior
    return new THREE.ShaderMaterial({
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        varying vec3 vWorldNormal;
        varying vec3 vLocalNormal;

        void main() {
          vLocalPos = position;
          vLocalNormal = normalize(normal);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        precision highp float;
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        varying vec3 vWorldNormal;
        varying vec3 vLocalNormal;

        uniform float uSurfaceType;
        uniform float uOpenAmount;
        uniform float uSpecScale;
        uniform float uCraterTint;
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

        float scratchPattern(vec3 p) {
          float s1 = abs(sin((p.x * 1.3 + p.z * 1.1) * 26.0 + fastNoise(p * 4.5) * 3.5));
          float s2 = abs(sin((p.x * 0.9 - p.z * 1.4) * 31.0 + fastNoise(p * 5.2 + 7.1) * 3.5));
          float s3 = abs(sin((p.y * 1.2 + p.z * 0.8) * 38.0 + fastNoise(p * 6.0 - 3.4) * 2.8));
          float groove1 = smoothstep(0.92, 0.995, s1);
          float groove2 = smoothstep(0.93, 0.995, s2);
          float groove3 = smoothstep(0.94, 0.995, s3);
          return clamp(groove1 + groove2 + groove3 * 0.7, 0.0, 1.0);
        }

        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);

          if (uSurfaceType > 1.5) {
            float d = max(0.0, dot(N, uKeyLight));
            gl_FragColor = vec4(vec3(0.03, 0.035, 0.045) * (0.4 + 0.6 * d), 1.0);
            return;
          }

          float closedStyle = clamp((1.0 - uOpenAmount * 0.75) * (0.45 + 0.55 * uCraterTint), 0.0, 1.0);

          vec3 baseAlbedo;
          float roughness;
          float specStrength;

          bool isInnerCavity = (dot(vLocalPos, vLocalNormal) < -0.15) && (length(vLocalPos) > 1.5);

          if (uSurfaceType < 0.5) {
            vec3 studioGrey = vec3(0.46, 0.49, 0.52);
            vec3 animeVioletGrey = vec3(0.47, 0.46, 0.59);
            baseAlbedo = mix(studioGrey, animeVioletGrey, closedStyle * 0.65);

            float fineGrain = fastNoise(vLocalPos * 18.0);
            baseAlbedo *= (0.95 + 0.10 * fineGrain);

            if (isInnerCavity) {
              float scratches = scratchPattern(vLocalPos) * clamp(uSpecScale * 0.85, 0.2, 1.6);
              baseAlbedo = mix(baseAlbedo * 0.92, baseAlbedo * 1.24, scratches * 0.48);
              float cavityAO = smoothstep(-2.4, 0.6, vWorldPos.y);
              baseAlbedo *= (0.68 + 0.32 * cavityAO);
              roughness = 22.0;
              specStrength = (0.65 + 0.45 * scratches) * uSpecScale;
            } else {
              roughness = 34.0;
              specStrength = 0.72 * uSpecScale;
            }
          } else {
            vec3 studioDarkTrim = vec3(0.09, 0.10, 0.12);
            vec3 animeDarkTrim  = vec3(0.16, 0.15, 0.26);
            baseAlbedo = mix(studioDarkTrim, animeDarkTrim, closedStyle * 0.75);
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

          float crescentHighlight = smoothstep(0.76, 0.88, dot(N, normalize(vec3(-0.55, 0.62, 0.56)))) * closedStyle * 0.22;
          if (uSurfaceType > 0.5) crescentHighlight *= 0.2;

          float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.0);
          vec3 rimTint = mix(vec3(0.45, 0.50, 0.58), vec3(0.32, 0.42, 0.75), closedStyle);

          vec3 color = baseAlbedo * (0.20 + diffKey * 0.92 + diffFill * 0.36 + diffRim * 0.18)
                     + vec3(0.92, 0.95, 1.0) * (specKey + specFill + crescentHighlight)
                     + rimTint * fresnel * 0.18;

          gl_FragColor = vec4(color, 1.0);
        }
      `,
      uniforms: {
        uSurfaceType: { value: surfaceType },
        uOpenAmount: podSharedUniforms.uOpenAmount,
        uSpecScale: podSharedUniforms.uSpecScale,
        uCraterTint: podSharedUniforms.uCraterTint,
        uKeyLight: podSharedUniforms.uKeyLight,
        uFillLight: podSharedUniforms.uFillLight,
        uRimLight: podSharedUniforms.uRimLight
      }
    });
  }

  const podMetalMat = createPodMetallicMaterial(0.0);
  const podDarkTrimMat = createPodMetallicMaterial(1.0);
  const podCavityDarkMat = createPodMetallicMaterial(2.0);

  // ==========================================================================
  // 2. WATERTIGHT 3D SPHERICAL LUNE SHELL GEOMETRY BUILDER
  // ==========================================================================
  function createSphericalLunePatchGeometry(
    rInner,
    rOuter,
    zAngleStart,
    zAngleEnd,
    alphaStart,
    alphaEnd,
    zSteps,
    alphaSteps
  ) {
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

    // 1. Outer & Inner Spherical Surfaces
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

    // 2. Alpha = alphaStart Side Wall & Alpha = alphaEnd Side Wall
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

    // 3. zAngle = zAngleStart (+Z Front Hub Collar Wall) & zAngle = zAngleEnd (-Z Back Hub Collar Wall)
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

  // ==========================================================================
  // 3. ASSEMBLING THE COMPLETE 3D CAPSULE BALL
  // ==========================================================================
  const capsuleRoot = new THREE.Group();

  // 1. LOWER HEMISPHERE BASE BOWL
  const lowerBowlGroup = new THREE.Group();
  capsuleRoot.add(lowerBowlGroup);

  const lowerBowlGeo = createSphericalLunePatchGeometry(
    2.14, 2.50,
    0.24, Math.PI - 0.25,
    Math.PI * 0.495, Math.PI * 1.505,
    44, 48
  );
  lowerBowlGroup.add(new THREE.Mesh(lowerBowlGeo, podMetalMat));

  const leftEquatorialBeltGeo = createSphericalLunePatchGeometry(
    2.15, 2.525,
    0.24, Math.PI - 0.25,
    -Math.PI * 0.545, -Math.PI * 0.492,
    40, 6
  );
  lowerBowlGroup.add(new THREE.Mesh(leftEquatorialBeltGeo, podDarkTrimMat));

  const rightEquatorialBeltGeo = createSphericalLunePatchGeometry(
    2.15, 2.525,
    0.24, Math.PI - 0.25,
    Math.PI * 0.492, Math.PI * 0.545,
    40, 6
  );
  lowerBowlGroup.add(new THREE.Mesh(rightEquatorialBeltGeo, podDarkTrimMat));

  function createLowerBellyDarkChannel(sideSign) {
    const geo = createSphericalLunePatchGeometry(
      2.46, 2.522,
      0.24, Math.PI - 0.25,
      sideSign > 0 ? 1.88 : (-1.88 - 0.085),
      sideSign > 0 ? (1.88 + 0.085) : -1.88,
      36, 5
    );
    return new THREE.Mesh(geo, podDarkTrimMat);
  }
  lowerBowlGroup.add(createLowerBellyDarkChannel(1));
  lowerBowlGroup.add(createLowerBellyDarkChannel(-1));

  for (const side of [-1, 1]) {
    const strutGeo = createSphericalLunePatchGeometry(
      2.46, 2.524,
      0.24, 0.42,
      side > 0 ? 1.54 : -1.92,
      side > 0 ? 1.92 : -1.54,
      10, 8
    );
    lowerBowlGroup.add(new THREE.Mesh(strutGeo, podDarkTrimMat));
  }

  // 2. FRONT HINGE HUB BOSS (+Z Pole)
  const frontHubGroup = new THREE.Group();
  capsuleRoot.add(frontHubGroup);

  const frontCollarGeo = createSphericalLunePatchGeometry(
    2.16, 2.53,
    0.20, 0.275,
    -Math.PI, Math.PI,
    8, 48
  );
  frontHubGroup.add(new THREE.Mesh(frontCollarGeo, podDarkTrimMat));

  const frontBossCyl = new THREE.Mesh(
    new THREE.CylinderBufferGeometry(0.51, 0.53, 0.46, 40),
    podMetalMat
  );
  frontBossCyl.rotation.x = Math.PI * 0.5;
  frontBossCyl.position.z = 2.27;
  frontHubGroup.add(frontBossCyl);

  const frontOuterCap = new THREE.Mesh(
    createSphericalLunePatchGeometry(2.10, 2.50, 0.001, 0.205, -Math.PI, Math.PI, 8, 40),
    podMetalMat
  );
  frontHubGroup.add(frontOuterCap);

  const frontPinhole = new THREE.Mesh(
    new THREE.CylinderBufferGeometry(0.055, 0.055, 0.48, 20),
    podCavityDarkMat
  );
  frontPinhole.rotation.x = Math.PI * 0.5;
  frontPinhole.position.z = 2.26;
  frontHubGroup.add(frontPinhole);

  // 3. BACK STEPPED CYLINDRICAL HINGE DRUM (-Z Pole)
  const backHubGroup = new THREE.Group();
  capsuleRoot.add(backHubGroup);

  const backCollarGeo = createSphericalLunePatchGeometry(
    2.16, 2.525,
    Math.PI - 0.275, Math.PI - 0.21,
    -Math.PI, Math.PI,
    8, 48
  );
  backHubGroup.add(new THREE.Mesh(backCollarGeo, podDarkTrimMat));

  const backInnerDisc = new THREE.Mesh(
    new THREE.CylinderBufferGeometry(0.54, 0.54, 0.14, 40),
    podMetalMat
  );
  backInnerDisc.rotation.x = Math.PI * 0.5;
  backInnerDisc.position.z = -2.12;
  backHubGroup.add(backInnerDisc);

  const numSteppedRings = 5;
  for (let rIdx = 0; rIdx < numSteppedRings; rIdx++) {
    const ringZ = -2.21 - rIdx * 0.095;
    const ringRad = 0.55 - rIdx * 0.032;

    const ringTorus = new THREE.Mesh(
      new THREE.TorusBufferGeometry(ringRad - 0.03, 0.038, 16, 40),
      podMetalMat
    );
    ringTorus.position.z = ringZ;
    backHubGroup.add(ringTorus);

    const ringGroove = new THREE.Mesh(
      new THREE.CylinderBufferGeometry(ringRad - 0.045, ringRad - 0.045, 0.09, 36),
      podDarkTrimMat
    );
    ringGroove.rotation.x = Math.PI * 0.5;
    ringGroove.position.z = ringZ;
    backHubGroup.add(ringGroove);
  }

  const backPinhole = new THREE.Mesh(
    new THREE.CylinderBufferGeometry(0.052, 0.052, 0.65, 20),
    podCavityDarkMat
  );
  backPinhole.rotation.x = Math.PI * 0.5;
  backPinhole.position.z = -2.35;
  backHubGroup.add(backPinhole);

  // ==========================================================================
  // 4. 2 x 4 NESTED TELESCOPING SPHERICAL LUNE VISOR SHELLS (LEFT & RIGHT)
  // ==========================================================================
  const DEG = Math.PI / 180.0;
  const luneLayerSpecs = [
    {
      rIn: 2.385, rOut: 2.455,
      aMinDeg: 65.5, aMaxDeg: 90.5,
      openDeltaDeg: 13.5,
      staggerStart: 0.18, staggerEnd: 0.92,
      hasRibBorder: true,
      isInnerMost: false
    },
    {
      rIn: 2.312, rOut: 2.382,
      aMinDeg: 43.5, aMaxDeg: 71.0,
      openDeltaDeg: 28.5,
      staggerStart: 0.12, staggerEnd: 0.95,
      hasRibBorder: true,
      isInnerMost: false
    },
    {
      rIn: 2.238, rOut: 2.308,
      aMinDeg: 21.5, aMaxDeg: 49.0,
      openDeltaDeg: 43.5,
      staggerStart: 0.06, staggerEnd: 0.98,
      hasRibBorder: true,
      isInnerMost: false
    },
    {
      rIn: 2.162, rOut: 2.234,
      aMinDeg: 0.0, aMaxDeg: 27.5,
      openDeltaDeg: 57.5,
      staggerStart: 0.00, staggerEnd: 1.00,
      hasRibBorder: false,
      isInnerMost: true
    }
  ];

  const telescopingPivots = [];

  for (const side of [-1, 1]) {
    for (let idx = 0; idx < luneLayerSpecs.length; idx++) {
      const spec = luneLayerSpecs[idx];
      const pivotGroup = new THREE.Group();
      capsuleRoot.add(pivotGroup);

      const aStart = side > 0 ? (spec.aMinDeg * DEG) : (-spec.aMaxDeg * DEG);
      const aEnd = side > 0 ? (spec.aMaxDeg * DEG) : (-spec.aMinDeg * DEG);

      const shellGeo = createSphericalLunePatchGeometry(
        spec.rIn, spec.rOut,
        0.255, Math.PI - 0.265,
        aStart, aEnd,
        40, 18
      );
      pivotGroup.add(new THREE.Mesh(shellGeo, podMetalMat));

      if (spec.hasRibBorder) {
        const ribEdgeDeg = spec.aMinDeg;
        const ribWidthDeg = 2.4;
        const rA0 = side > 0 ? (ribEdgeDeg * DEG) : (-(ribEdgeDeg + ribWidthDeg) * DEG);
        const rA1 = side > 0 ? ((ribEdgeDeg + ribWidthDeg) * DEG) : (-ribEdgeDeg * DEG);

        const ribGeo = createSphericalLunePatchGeometry(
          spec.rIn + 0.01, spec.rOut + 0.018,
          0.255, Math.PI - 0.265,
          rA0, rA1,
          38, 4
        );
        pivotGroup.add(new THREE.Mesh(ribGeo, podDarkTrimMat));
      }

      if (spec.isInnerMost) {
        const seamA0 = side > 0 ? 0.0 : (-0.65 * DEG);
        const seamA1 = side > 0 ? (0.65 * DEG) : 0.0;
        const seamGeo = createSphericalLunePatchGeometry(
          spec.rIn, spec.rOut + 0.004,
          0.255, Math.PI - 0.265,
          seamA0, seamA1,
          36, 2
        );
        pivotGroup.add(new THREE.Mesh(seamGeo, podDarkTrimMat));

        const tabA0 = side > 0 ? (0.0 * DEG) : (-4.2 * DEG);
        const tabA1 = side > 0 ? (4.2 * DEG) : (0.0 * DEG);
        const latchTabGeo = createSphericalLunePatchGeometry(
          spec.rIn - 0.032, spec.rOut + 0.022,
          1.30, 1.84,
          tabA0, tabA1,
          14, 5
        );
        pivotGroup.add(new THREE.Mesh(latchTabGeo, podMetalMat));

        const dimpleZAngles = [1.41, 1.57, 1.73];
        const dimpleAlpha = side * (1.8 * DEG);
        const dimpleR = 0.5 * (spec.rIn + spec.rOut);

        for (let dIdx = 0; dIdx < 3; dIdx++) {
          const zAng = dimpleZAngles[dIdx];
          const sinZ = Math.sin(zAng);
          const cosZ = Math.cos(zAng);
          const sinA = Math.sin(dimpleAlpha);
          const cosA = Math.cos(dimpleAlpha);

          const dx = dimpleR * sinZ * sinA;
          const dy = dimpleR * sinZ * cosA;
          const dz = dimpleR * cosZ;

          const dimpleGroup = new THREE.Group();
          dimpleGroup.position.set(dx, dy, dz);

          const lipNormal = new THREE.Vector3(-side * cosA, sinA, 0).normalize();
          dimpleGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lipNormal);

          const dimpleRim = new THREE.Mesh(
            new THREE.CylinderBufferGeometry(0.052, 0.052, 0.026, 20),
            podDarkTrimMat
          );
          dimpleGroup.add(dimpleRim);

          const dimpleInner = new THREE.Mesh(
            new THREE.CylinderBufferGeometry(0.040, 0.040, 0.030, 20),
            podMetalMat
          );
          dimpleGroup.add(dimpleInner);

          pivotGroup.add(dimpleGroup);
        }

        const slotAlphasDeg = [7.5, 14.5, 21.5];
        for (let sIdx = 0; sIdx < 3; sIdx++) {
          const sA0 = side > 0 ? (slotAlphasDeg[sIdx] * DEG) : (-(slotAlphasDeg[sIdx] + 3.2) * DEG);
          const sA1 = side > 0 ? ((slotAlphasDeg[sIdx] + 3.2) * DEG) : (-slotAlphasDeg[sIdx] * DEG);
          const slotGeo = createSphericalLunePatchGeometry(
            spec.rIn - 0.012, spec.rIn + 0.025,
            0.46, 0.76,
            sA0, sA1,
            8, 4
          );
          pivotGroup.add(new THREE.Mesh(slotGeo, podCavityDarkMat));
        }
      }

      telescopingPivots.push({
        group: pivotGroup,
        side: side,
        openDeltaRad: spec.openDeltaDeg * DEG,
        staggerStart: spec.staggerStart,
        staggerEnd: spec.staggerEnd
      });
    }
  }

  // ==========================================================================
  // 5. SMOOTH S-CURVE TELESCOPING KINEMATICS
  // ==========================================================================
  let openAmount = 0.0;
  let cycleTimer = 0.0;

  function quinticSmoothstep(edge0, edge1, x) {
    const t = Math.max(0.0, Math.min(1.0, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  }

  function applyPodOpeningPose(openProgress) {
    openAmount = Math.max(0.0, Math.min(1.0, openProgress));
    podSharedUniforms.uOpenAmount.value = openAmount;

    for (let i = 0; i < telescopingPivots.length; i++) {
      const item = telescopingPivots[i];
      const localT = quinticSmoothstep(item.staggerStart, item.staggerEnd, openAmount);
      item.group.rotation.z = -item.side * item.openDeltaRad * localT;
    }

    const actuatorPulse = Math.sin(openAmount * Math.PI);
    backHubGroup.position.z = -0.04 * actuatorPulse;
    frontHubGroup.position.z = 0.025 * actuatorPulse;
  }

  function setOpenAmount(value) {
    applyPodOpeningPose(value);
  }

  function update(dt, speed = 1.0) {
    if (typeof dt !== 'number' || !Number.isFinite(dt) || dt <= 0) return;

    const CYCLE_LEN = 8.4;
    cycleTimer = (cycleTimer + dt * speed) % CYCLE_LEN;
    const t = cycleTimer;

    let newOpen = 0.0;
    if (t < 1.1) {
      newOpen = 0.0;
    } else if (t < 3.7) {
      newOpen = quinticSmoothstep(1.1, 3.7, t);
    } else if (t < 6.2) {
      newOpen = 1.0;
    } else {
      newOpen = 1.0 - quinticSmoothstep(6.2, 8.4, t);
    }

    applyPodOpeningPose(newOpen);
  }

  applyPodOpeningPose(0.0);

  return {
    group: capsuleRoot,
    setOpenAmount,
    update,
    uniforms: podSharedUniforms
  };
}

