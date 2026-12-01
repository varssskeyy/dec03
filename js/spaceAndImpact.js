import * as THREE from 'three';

function createRadialGlowTexture(stops) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const GLSL_NOISE = /* glsl */ `
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float vnoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
          mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
          mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = p * 2.04 + vec3(7.3, 11.7, 5.1);
      a *= 0.5;
    }
    return v;
  }
`;

function createTailConeGeometry(length, frontRadius, backRadius) {
  const geo = new THREE.CylinderGeometry(frontRadius, backRadius, length, 20, 14, true);
  geo.rotateZ(-Math.PI / 2);
  geo.translate(-length * 0.5, 0, 0);
  return geo;
}

/**
 * Builds Stage 0 Deep Space + Earth, Fiery Bow-Shock & Plasma Tail Wrapper
 * around the sealed capsule, and Stage 3 Ground Impact + Molten Crater.
 */
export function createSpaceAndImpact({ scene, sunDir, isLowEndMobile = false }) {
  const pixelRatioCap = Math.min(window.devicePixelRatio || 1, isLowEndMobile ? 1.0 : 1.5);

  // =========================================================================
  // 1. STAGE 0: DEEP SPACE STARFIELD & GPU-SHADER 3D EARTH
  // =========================================================================
  const spaceGroup = new THREE.Group();
  scene.add(spaceGroup);

  const starCount = isLowEndMobile ? 800 : 1600;
  const sPos = new Float32Array(starCount * 3);
  const sCol = new Float32Array(starCount * 3);
  const sSize = new Float32Array(starCount);
  const sPhase = new Float32Array(starCount);

  const palette = [
    new THREE.Color('#ffffff'),
    new THREE.Color('#cfe4ff'),
    new THREE.Color('#9ec4ff'),
    new THREE.Color('#fff1d4')
  ];

  for (let i = 0; i < starCount; i++) {
    sPos[i * 3]     = (Math.random() - 0.5) * 95;
    sPos[i * 3 + 1] = (Math.random() - 0.5) * 65;
    sPos[i * 3 + 2] = -28 - Math.random() * 55;

    const c = palette[Math.floor(Math.random() * palette.length)];
    const b = 0.45 + Math.pow(Math.random(), 2.0) * 0.75;
    sCol[i * 3]     = c.r * b;
    sCol[i * 3 + 1] = c.g * b;
    sCol[i * 3 + 2] = c.b * b;

    sSize[i] = Math.random() > 0.96 ? (3.0 + Math.random() * 2.2) : (1.0 + Math.random() * 1.6);
    sPhase[i] = Math.random() * Math.PI * 2.0;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhase, 1));

  const starfieldMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatioCap },
      uOpacity: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uTime;
      uniform float uPixelRatio;
      void main() {
        vColor = color;
        vTwinkle = 0.72 + 0.28 * sin(uTime * (1.4 + mod(aPhase, 2.0)) + aPhase * 5.0);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * (46.0 / max(-mvPos.z, 1.0)), 1.0, 6.5);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uOpacity;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float a = exp(-d * d * 26.0) * vTwinkle * uOpacity;
        gl_FragColor = vec4(vColor, a);
      }
    `
  });
  spaceGroup.add(new THREE.Points(starGeo, starfieldMat));

  const earthGroup = new THREE.Group();
  earthGroup.rotation.z = 0.30;
  spaceGroup.add(earthGroup);

  const EARTH_R = 5.4;
  const earthGeo = new THREE.SphereGeometry(EARTH_R, isLowEndMobile ? 32 : 44, isLowEndMobile ? 24 : 32);
  const earthMaterial = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: sunDir.clone() },
      uMeteorPos: { value: new THREE.Vector3() },
      uMeteorPower: { value: 1.0 },
      uOpacity: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalDir;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vLocalDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vLocalDir;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uMeteorPos;
      uniform float uMeteorPower;
      uniform float uOpacity;

      ${GLSL_NOISE}

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 p = normalize(vLocalDir);

        float cont = fbm(p * 2.3 + vec3(1.8, -0.7, 0.9));
        float detail = fbm(p * 7.5 + vec3(cont * 0.8));
        float elev = cont * 0.8 + detail * 0.2;
        float absLat = abs(p.y);

        bool isIce = absLat > (0.83 - detail * 0.1);
        float seaLevel = 0.50;

        vec3 albedo;
        float oceanMask = 0.0;
        float cityMask = 0.0;

        if (isIce) {
          albedo = vec3(0.88, 0.92, 0.96);
        } else if (elev < seaLevel) {
          float coastal = pow(clamp(1.0 - (seaLevel - elev) / 0.22, 0.0, 1.0), 3.0);
          albedo = mix(vec3(0.03, 0.11, 0.30), vec3(0.10, 0.34, 0.56), coastal);
          oceanMask = 1.0;
        } else {
          float lh = clamp((elev - seaLevel) / 0.34, 0.0, 1.0);
          float arid = clamp((1.0 - absLat * 1.45) * (1.2 - detail * 1.3), 0.0, 1.0);
          vec3 lush = mix(vec3(0.09, 0.28, 0.11), vec3(0.36, 0.38, 0.18), lh);
          vec3 desert = vec3(0.68, 0.56, 0.36);
          albedo = mix(lush, desert, smoothstep(0.15, 0.72, arid));
          albedo = mix(albedo, vec3(0.85, 0.88, 0.92), smoothstep(0.70, 0.92, lh));

          float cNoise = vnoise(p * 26.0);
          cityMask = smoothstep(0.68, 0.85, cNoise) * step(lh, 0.38) * step(absLat, 0.7);
        }

        vec3 cp = p + vec3(uTime * 0.015, 0.0, -uTime * 0.01);
        float cRaw = fbm(cp * 4.2 + vec3(fbm(cp * 2.5) * 1.1));
        float cloud = smoothstep(0.49, 0.78, cRaw);

        float NdotL = dot(N, L);
        float dayFactor = smoothstep(-0.15, 0.24, NdotL);
        float diffuse = max(NdotL, 0.0);

        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 38.0) * oceanMask * 0.55 * dayFactor;

        vec3 dayCol = albedo * (diffuse * 1.15 + 0.05) + vec3(0.9, 0.95, 1.0) * spec;
        dayCol = mix(dayCol, vec3(0.94, 0.96, 1.0) * (0.1 + 0.95 * dayFactor), cloud * 0.76);

        float terminator = exp(-pow((NdotL + 0.02) * 7.0, 2.0));
        dayCol += vec3(0.35, 0.15, 0.06) * terminator * 0.45;
        vec3 nightCol = albedo * 0.03 + vec3(1.5, 0.98, 0.38) * cityMask * (1.0 - dayFactor) * (1.0 - cloud * 0.6);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
        vec3 rim = vec3(0.24, 0.58, 1.1) * fresnel * (0.2 + 0.75 * dayFactor);

        vec3 toMeteor = uMeteorPos - vWorldPos;
        float mDist = length(toMeteor);
        float mNdotL = max(dot(N, toMeteor / max(mDist, 0.001)), 0.0);
        float mAtten = 1.0 / (1.0 + 0.025 * mDist * mDist);
        vec3 meteorGlow = vec3(2.3, 0.85, 0.22) * mNdotL * mAtten * uMeteorPower * 2.6;

        vec3 col = mix(nightCol, dayCol, dayFactor) + rim + meteorGlow;
        gl_FragColor = vec4(col, uOpacity);
      }
    `
  });
  const earthMesh = new THREE.Mesh(earthGeo, earthMaterial);
  earthGroup.add(earthMesh);

  const atmoGeo = new THREE.SphereGeometry(EARTH_R * 1.085, isLowEndMobile ? 28 : 36, isLowEndMobile ? 20 : 28);
  const atmoMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uSunDir: { value: sunDir.clone() },
      uMeteorPos: { value: new THREE.Vector3() },
      uMeteorPower: { value: 1.0 },
      uOpacity: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      uniform vec3 uSunDir;
      uniform vec3 uMeteorPos;
      uniform float uMeteorPower;
      uniform float uOpacity;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float intensity = pow(clamp(0.68 - dot(N, -V), 0.0, 1.0), 3.4);
        float sunSide = smoothstep(-0.35, 0.55, dot(N, normalize(uSunDir)));
        vec3 skyBlue = vec3(0.26, 0.64, 1.35) * intensity * (0.3 + 0.95 * sunSide);

        vec3 toMeteor = uMeteorPos - vWorldPos;
        float mDist = length(toMeteor);
        float mGlow = 1.0 / (1.0 + 0.022 * mDist * mDist);
        vec3 entryGlow = vec3(2.2, 0.8, 0.22) * intensity * mGlow * uMeteorPower * 2.8;

        vec3 col = skyBlue + entryGlow;
        gl_FragColor = vec4(col, clamp(intensity * 1.15, 0.0, 1.0) * uOpacity);
      }
    `
  });
  earthGroup.add(new THREE.Mesh(atmoGeo, atmoMaterial));

  // =========================================================================
  // 2. FIERY BOW SHOCK, VOLUMETRIC PLASMA TAIL & STREAMING EMBERS CARRIER
  // =========================================================================
  const meteorGroup = new THREE.Group();
  scene.add(meteorGroup);

  const capsuleMount = new THREE.Group();
  capsuleMount.scale.setScalar(0.60);
  meteorGroup.add(capsuleMount);

  const flameEffectsGroup = new THREE.Group();
  meteorGroup.add(flameEffectsGroup);

  const bowGeo = new THREE.SphereGeometry(1.92, isLowEndMobile ? 20 : 28, isLowEndMobile ? 14 : 20, 0, Math.PI * 2, 0, Math.PI * 0.56);
  bowGeo.rotateZ(-Math.PI / 2);
  const bowShockMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 1.0 } },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying vec2 vUv;
      uniform float uTime;
      uniform float uOpacity;
      ${GLSL_NOISE}
      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.3);
        float skirt = smoothstep(0.0, 0.45, vUv.y);
        float turb = fbm(vLocalPos * 2.0 + vec3(uTime * 6.5, 0.0, 0.0));
        float intensity = rim * skirt * (0.7 + 0.5 * turb) * uOpacity;
        vec3 col = mix(vec3(1.2, 0.3, 0.03), vec3(2.0, 1.05, 0.35), smoothstep(0.25, 0.9, vUv.y));
        gl_FragColor = vec4(col * intensity * 1.4, clamp(intensity, 0.0, 1.0));
      }
    `
  });
  const bowMesh = new THREE.Mesh(bowGeo, bowShockMaterial);
  bowMesh.position.set(0.18, 0, 0);
  flameEffectsGroup.add(bowMesh);

  const cyanCoreTex = createRadialGlowTexture([
    [0.0, 'rgba(255, 255, 255, 1.0)'],
    [0.22, 'rgba(205, 240, 255, 0.82)'],
    [0.52, 'rgba(95, 175, 255, 0.28)'],
    [1.0, 'rgba(0, 0, 0, 0.0)']
  ]);
  const wakeFlareSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: cyanCoreTex,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.9
  }));
  wakeFlareSprite.scale.set(6.2, 4.8, 1);
  wakeFlareSprite.position.set(-1.95, 0.08, 0);
  flameEffectsGroup.add(wakeFlareSprite);

  const warmHaloTex = createRadialGlowTexture([
    [0.0, 'rgba(255, 235, 175, 0.85)'],
    [0.30, 'rgba(255, 130, 35, 0.48)'],
    [0.65, 'rgba(220, 55, 10, 0.14)'],
    [1.0, 'rgba(0, 0, 0, 0.0)']
  ]);
  const frontGlowSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: warmHaloTex,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.38
  }));
  frontGlowSprite.scale.set(5.4, 5.4, 1);
  frontGlowSprite.position.set(0.55, 0, 0);
  flameEffectsGroup.add(frontGlowSprite);

  const tailVert = /* glsl */ `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vWorldPos;
    varying vec3 vLocalPos;
    uniform float uTime;
    uniform float uTurbulence;
    void main() {
      vUv = uv;
      vLocalPos = position;
      float distAlong = 1.0 - uv.y;
      vec3 p = position;
      p.y += sin(position.x * 0.55 + uTime * 9.0) * uTurbulence * distAlong * 0.45;
      p.z += cos(position.x * 0.45 + uTime * 7.2) * uTurbulence * distAlong * 0.45;
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vWorldPos = wp.xyz;
      vNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const coreTailMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uTurbulence: { value: 0.25 }, uOpacity: { value: 1.0 } },
    vertexShader: tailVert,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      uniform float uTime;
      uniform float uOpacity;
      ${GLSL_NOISE}
      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float soft = pow(abs(dot(N, V)), 1.3);
        float head = smoothstep(1.0, 0.90, vUv.y);
        float tail = pow(smoothstep(0.0, 0.96, vUv.y), 1.9);
        float streak = fbm(vec3(vLocalPos.x * 0.35 + uTime * 8.5, vLocalPos.y * 1.2, vLocalPos.z * 1.2));
        float a = soft * head * tail * (0.55 + 0.7 * streak) * uOpacity;
        vec3 col = mix(vec3(1.5, 0.85, 0.4), vec3(1.4, 1.75, 2.0), smoothstep(0.25, 0.85, vUv.y));
        gl_FragColor = vec4(col * a, clamp(a, 0.0, 1.0));
      }
    `
  });
  const coreTail = new THREE.Mesh(createTailConeGeometry(13.5, 1.12, 0.4), coreTailMaterial);
  coreTail.position.set(-0.5, 0, 0);
  flameEffectsGroup.add(coreTail);

  const fireTailMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uTurbulence: { value: 0.72 }, uOpacity: { value: 1.0 } },
    vertexShader: tailVert,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      uniform float uTime;
      uniform float uOpacity;
      ${GLSL_NOISE}
      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float soft = pow(abs(dot(N, V)), 1.15);
        float head = smoothstep(1.0, 0.92, vUv.y);
        float tail = pow(smoothstep(0.0, 0.96, vUv.y), 1.6);
        float n1 = fbm(vec3(vLocalPos.x * 0.22 + uTime * 6.5, vLocalPos.y * 0.95, vLocalPos.z * 0.95));
        float wisps = pow(clamp(n1 * 1.15, 0.0, 1.0), 1.35);
        float a = soft * head * tail * wisps * 1.15 * uOpacity;
        vec3 col = mix(vec3(1.0, 0.22, 0.04), vec3(1.75, 0.72, 0.18), smoothstep(0.12, 0.7, vUv.y));
        col = mix(col, vec3(1.9, 1.4, 0.9), smoothstep(0.65, 0.96, vUv.y));
        gl_FragColor = vec4(col * a, clamp(a, 0.0, 1.0));
      }
    `
  });
  const fireTail = new THREE.Mesh(createTailConeGeometry(23.0, 1.55, 2.35), fireTailMaterial);
  fireTail.position.set(-0.35, 0.12, 0);
  flameEffectsGroup.add(fireTail);

  const ionTailMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uTurbulence: { value: 0.95 }, uOpacity: { value: 1.0 } },
    vertexShader: tailVert,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      uniform float uTime;
      uniform float uOpacity;
      ${GLSL_NOISE}
      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float soft = pow(abs(dot(N, V)), 1.0);
        float head = smoothstep(1.0, 0.88, vUv.y);
        float tail = pow(smoothstep(0.0, 0.94, vUv.y), 1.45);
        float rays = fbm(vec3(vLocalPos.x * 0.15 + uTime * 5.0, vLocalPos.y * 0.8, vLocalPos.z * 0.8));
        float a = soft * head * tail * smoothstep(0.25, 0.82, rays) * 0.9 * uOpacity;
        vec3 col = mix(vec3(0.35, 0.12, 0.95), vec3(0.2, 0.55, 1.5), smoothstep(0.15, 0.75, rays));
        gl_FragColor = vec4(col * a, clamp(a, 0.0, 1.0));
      }
    `
  });
  const ionTail = new THREE.Mesh(createTailConeGeometry(29.0, 1.85, 3.9), ionTailMaterial);
  ionTail.position.set(-0.55, -0.18, 0);
  flameEffectsGroup.add(ionTail);

  const emberCount = isLowEndMobile ? 250 : 560;
  const emberPos = new Float32Array(emberCount * 3);
  const emberSeeds = new Float32Array(emberCount);
  const emberSizes = new Float32Array(emberCount);

  for (let i = 0; i < emberCount; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = 0.65 + Math.random() * 1.25;
    emberPos[i * 3]     = Math.cos(ang) * rad;
    emberPos[i * 3 + 1] = Math.sin(ang) * rad;
    emberPos[i * 3 + 2] = 0.75 + Math.random() * 1.15;
    emberSeeds[i] = Math.random();
    emberSizes[i] = 2.0 + Math.random() * 4.2;
  }

  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  emberGeo.setAttribute('aSeed', new THREE.BufferAttribute(emberSeeds, 1));
  emberGeo.setAttribute('aSize', new THREE.BufferAttribute(emberSizes, 1));

  const meteorEmbersMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatioCap },
      uOpacity: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aSize;
      varying float vLife;
      varying float vSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      void main() {
        float life = fract(aSeed + uTime * position.z * 0.75);
        vLife = life;
        vSeed = aSeed;
        float x = -0.25 - life * 24.0;
        float spread = 0.75 + life * 1.85;
        float y = position.x * spread + sin(uTime * 7.0 + aSeed * 25.0) * life * 0.35;
        float z = position.y * spread + cos(uTime * 6.0 + aSeed * 20.0) * life * 0.35;
        vec4 mvPos = modelViewMatrix * vec4(x, y, z, 1.0);
        gl_PointSize = clamp(aSize * (1.0 - life * 0.5) * uPixelRatio * (24.0 / max(-mvPos.z, 1.0)), 1.5, 16.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vLife;
      varying float vSeed;
      uniform float uOpacity;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float spark = exp(-d * d * 24.0);
        float fade = smoothstep(0.0, 0.06, vLife) * (1.0 - smoothstep(0.55, 1.0, vLife)) * uOpacity;
        vec3 col = mix(vec3(2.2, 1.9, 1.3), vec3(1.9, 0.6, 0.12), smoothstep(0.05, 0.45, vLife));
        if (vSeed > 0.80) {
          col = mix(vec3(1.5, 2.0, 2.5), vec3(0.35, 0.65, 1.9), smoothstep(0.1, 0.65, vLife));
        }
        gl_FragColor = vec4(col * spark * fade, spark * fade);
      }
    `
  });

  const emberPoints = new THREE.Points(emberGeo, meteorEmbersMat);
  emberPoints.frustumCulled = false;
  flameEffectsGroup.add(emberPoints);

  // =========================================================================
  // 3. STAGE 3: GROUND IMPACT, SHOCKWAVE, DEBRIS & PERSISTENT MOLTEN CRATER
  // =========================================================================
  const impactGroup = new THREE.Group();
  impactGroup.visible = false;
  scene.add(impactGroup);

  const groundTiltX = -Math.PI * 0.39;
  const craterGeo = new THREE.PlaneGeometry(7.2, 7.2);
  const craterMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uAge: { value: 0 }, uOpacity: { value: 1.0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uAge;
      uniform float uOpacity;
      ${GLSL_NOISE}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        float n1 = fbm(vec3(p * 3.8, 1.4));
        float n2 = fbm(vec3(p * 9.5 + vec2(n1 * 1.2), 3.7));
        float distortedR = r + (n1 - 0.5) * 0.24;

        float scorchAlpha = smoothstep(0.96, 0.34, distortedR);
        float rimMask = exp(-pow((distortedR - 0.44) * 7.5, 2.0));
        float bowlMask = smoothstep(0.46, 0.06, distortedR);

        float crackNoise = abs(n2 - 0.5);
        float cracks = (1.0 - smoothstep(0.0, 0.085, crackNoise)) * smoothstep(0.72, 0.15, distortedR);
        float heatPulse = 0.82 + 0.18 * sin(uTime * 2.8 + n1 * 7.0);
        float coolDown = mix(1.8, 0.85, clamp(uAge / 5.5, 0.0, 1.0));

        vec3 sootCol = vec3(0.035, 0.03, 0.028);
        vec3 rimCol  = vec3(0.11, 0.085, 0.072);
        vec3 lavaRed = vec3(1.15, 0.22, 0.03);
        vec3 lavaHot = vec3(2.1, 0.95, 0.22);

        vec3 col = mix(sootCol, rimCol, rimMask * 0.85);
        float moltenAmt = clamp(bowlMask * (0.45 + 0.55 * n2) + cracks * 0.95, 0.0, 1.0) * heatPulse * coolDown;
        col = mix(col, mix(lavaRed, lavaHot, smoothstep(0.25, 0.85, moltenAmt)), clamp(moltenAmt, 0.0, 1.0));

        float fadeIn = smoothstep(0.0, 0.25, uAge);
        float alpha = clamp(scorchAlpha * 0.88 + moltenAmt * 0.45, 0.0, 0.95) * fadeIn * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
  const craterMesh = new THREE.Mesh(craterGeo, craterMaterial);
  craterMesh.rotation.x = groundTiltX;
  impactGroup.add(craterMesh);

  const shockGeo = new THREE.PlaneGeometry(18.0, 18.0);
  const shockwaveMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uAge: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uAge;
      void main() {
        float t = uAge / 1.45;
        if (t >= 1.0 || t < 0.0) discard;
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float radius = 0.06 + pow(t, 0.65) * 0.92;
        float width = mix(0.08, 0.18, t);
        float ring = exp(-pow((r - radius) / width, 2.0));
        float fade = pow(1.0 - t, 1.65);
        vec3 col = mix(vec3(2.0, 1.5, 0.9), vec3(1.5, 0.42, 0.08), t);
        float a = ring * fade * 0.95;
        gl_FragColor = vec4(col * a, a);
      }
    `
  });
  const shockMesh = new THREE.Mesh(shockGeo, shockwaveMaterial);
  shockMesh.rotation.x = groundTiltX;
  shockMesh.position.y = 0.1;
  impactGroup.add(shockMesh);

  const flareTex = createRadialGlowTexture([
    [0.0, 'rgba(255, 255, 245, 1.0)'],
    [0.25, 'rgba(255, 175, 70, 0.85)'],
    [0.58, 'rgba(220, 65, 10, 0.30)'],
    [1.0, 'rgba(0, 0, 0, 0.0)']
  ]);
  const impactFlareSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: flareTex,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0
  }));
  impactFlareSprite.position.y = 0.4;
  impactGroup.add(impactFlareSprite);

  const debrisCount = isLowEndMobile ? 80 : 150;
  const dVel = new Float32Array(debrisCount * 3);
  const dSeeds = new Float32Array(debrisCount);
  const dSizes = new Float32Array(debrisCount);
  for (let i = 0; i < debrisCount; i++) {
    const ang = Math.random() * Math.PI * 2;
    const horiz = 1.6 + Math.random() * 6.8;
    const vert = 3.2 + Math.random() * 8.5;
    dVel[i * 3]     = Math.cos(ang) * horiz;
    dVel[i * 3 + 1] = vert;
    dVel[i * 3 + 2] = Math.sin(ang) * horiz * 0.6;
    dSeeds[i] = Math.random();
    dSizes[i] = 3.5 + Math.random() * 7.5;
  }
  const debrisGeo = new THREE.BufferGeometry();
  debrisGeo.setAttribute('position', new THREE.BufferAttribute(dVel, 3));
  debrisGeo.setAttribute('aSeed', new THREE.BufferAttribute(dSeeds, 1));
  debrisGeo.setAttribute('aSize', new THREE.BufferAttribute(dSizes, 1));

  const debrisMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uAge: { value: 0 }, uPixelRatio: { value: pixelRatioCap } },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aSize;
      varying float vAlpha;
      varying float vSeed;
      uniform float uAge;
      uniform float uPixelRatio;
      void main() {
        float life = uAge / (1.3 + aSeed * 1.3);
        vSeed = aSeed;
        vAlpha = clamp(1.0 - life, 0.0, 1.0);
        float t = uAge;
        vec3 pos = position * t;
        pos.y -= 5.8 * t * t;
        pos.y = max(pos.y, -0.3);
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = clamp(aSize * (0.4 + 0.6 * vAlpha) * uPixelRatio * (22.0 / max(-mvPos.z, 1.0)), 1.5, 22.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vSeed;
      void main() {
        if (vAlpha <= 0.01) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float shape = exp(-d * d * 18.0);
        vec3 col = mix(vec3(1.5, 0.35, 0.06), vec3(2.4, 1.5, 0.65), vSeed);
        gl_FragColor = vec4(col * shape * vAlpha, shape * vAlpha);
      }
    `
  });
  const debrisPoints = new THREE.Points(debrisGeo, debrisMat);
  debrisPoints.frustumCulled = false;
  impactGroup.add(debrisPoints);

  const sparkCount = isLowEndMobile ? 30 : 58;
  const spPos = new Float32Array(sparkCount * 3);
  const spSeeds = new Float32Array(sparkCount);
  for (let i = 0; i < sparkCount; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.random() * 1.55;
    spPos[i * 3]     = Math.cos(ang) * rad;
    spPos[i * 3 + 1] = 0.35 + Math.random() * 0.45;
    spPos[i * 3 + 2] = Math.sin(ang) * rad * 0.5;
    spSeeds[i] = Math.random();
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  sparkGeo.setAttribute('aSeed', new THREE.BufferAttribute(spSeeds, 1));

  const aftermathSparksMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uAge: { value: 0 }, uPixelRatio: { value: pixelRatioCap }, uOpacity: { value: 1.0 } },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      varying float vLife;
      uniform float uTime;
      uniform float uPixelRatio;
      void main() {
        float life = fract(aSeed + uTime * position.y * 0.42);
        vLife = life;
        vec3 p = vec3(
          position.x + sin(uTime * 1.8 + aSeed * 18.0) * life * 0.55,
          life * 4.2,
          position.z + cos(uTime * 1.5 + aSeed * 14.0) * life * 0.35
        );
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((3.0 + aSeed * 3.2) * (1.0 - life * 0.5) * uPixelRatio * (22.0 / max(-mvPos.z, 1.0)), 1.5, 12.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vLife;
      uniform float uAge;
      uniform float uOpacity;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float glow = exp(-d * d * 24.0);
        float fade = smoothstep(0.0, 0.15, vLife) * (1.0 - smoothstep(0.65, 1.0, vLife)) * smoothstep(0.0, 0.6, uAge) * uOpacity;
        vec3 col = mix(vec3(2.2, 1.35, 0.35), vec3(1.4, 0.35, 0.05), vLife);
        gl_FragColor = vec4(col * glow * fade, glow * fade);
      }
    `
  });
  const aftermathSparks = new THREE.Points(sparkGeo, aftermathSparksMat);
  aftermathSparks.frustumCulled = false;
  impactGroup.add(aftermathSparks);

  const smokeCount = isLowEndMobile ? 18 : 34;
  const smPos = new Float32Array(smokeCount * 3);
  const smSeeds = new Float32Array(smokeCount);
  for (let i = 0; i < smokeCount; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.random() * 1.1;
    smPos[i * 3]     = Math.cos(ang) * rad;
    smPos[i * 3 + 1] = 0.22 + Math.random() * 0.24;
    smPos[i * 3 + 2] = Math.sin(ang) * rad * 0.4;
    smSeeds[i] = Math.random();
  }
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smPos, 3));
  smokeGeo.setAttribute('aSeed', new THREE.BufferAttribute(smSeeds, 1));

  const aftermathSmokeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uAge: { value: 0 }, uPixelRatio: { value: pixelRatioCap }, uOpacity: { value: 1.0 } },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      varying float vLife;
      uniform float uTime;
      uniform float uPixelRatio;
      void main() {
        float life = fract(aSeed + uTime * position.y * 0.45);
        vLife = life;
        vec3 p = vec3(
          position.x * (0.7 + life * 1.4) + sin(uTime * 0.9 + aSeed * 12.0) * life * 0.85,
          life * 4.8 + 0.15,
          position.z
        );
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((38.0 + life * 72.0) * uPixelRatio * (20.0 / max(-mvPos.z, 1.0)), 18.0, 140.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vLife;
      uniform float uAge;
      uniform float uOpacity;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float puff = exp(-d * d * 9.5);
        float fade = smoothstep(0.0, 0.18, vLife) * pow(1.0 - vLife, 1.5) * smoothstep(0.0, 0.5, uAge);
        vec3 col = mix(vec3(0.32, 0.16, 0.08), vec3(0.11, 0.11, 0.12), smoothstep(0.0, 0.45, vLife));
        gl_FragColor = vec4(col, puff * fade * 0.36 * uOpacity);
      }
    `
  });
  const smokePoints = new THREE.Points(smokeGeo, aftermathSmokeMat);
  smokePoints.frustumCulled = false;
  impactGroup.add(smokePoints);

  function setFlameOpacity(alpha) {
    const a = Math.max(0, Math.min(1, alpha));
    flameEffectsGroup.visible = a > 0.005;
    bowShockMaterial.uniforms.uOpacity.value = a;
    coreTailMaterial.uniforms.uOpacity.value = a;
    fireTailMaterial.uniforms.uOpacity.value = a;
    ionTailMaterial.uniforms.uOpacity.value = a;
    meteorEmbersMat.uniforms.uOpacity.value = a;
    wakeFlareSprite.material.opacity = 0.75 * a;
    frontGlowSprite.material.opacity = 0.38 * a;
  }

  function setPixelRatio(pr) {
    meteorEmbersMat.uniforms.uPixelRatio.value = pr;
    starfieldMat.uniforms.uPixelRatio.value = pr;
    debrisMat.uniforms.uPixelRatio.value = pr;
    aftermathSparksMat.uniforms.uPixelRatio.value = pr;
    aftermathSmokeMat.uniforms.uPixelRatio.value = pr;
  }

  function updateClocks(simTime, dt, earthMeteorPos, meteorPower) {
    bowShockMaterial.uniforms.uTime.value = simTime;
    coreTailMaterial.uniforms.uTime.value = simTime;
    fireTailMaterial.uniforms.uTime.value = simTime;
    ionTailMaterial.uniforms.uTime.value = simTime;
    meteorEmbersMat.uniforms.uTime.value = simTime;
    starfieldMat.uniforms.uTime.value = simTime;
    earthMaterial.uniforms.uTime.value = simTime;

    if (spaceGroup.visible) {
      earthMesh.rotation.y += dt * 0.045;
      if (earthMeteorPos) {
        earthMaterial.uniforms.uMeteorPos.value.copy(earthMeteorPos);
        earthMaterial.uniforms.uMeteorPower.value = meteorPower;
        atmoMaterial.uniforms.uMeteorPos.value.copy(earthMeteorPos);
        atmoMaterial.uniforms.uMeteorPower.value = meteorPower;
      }
    }
  }

  function updateCrater(simTime, age) {
    craterMaterial.uniforms.uTime.value = simTime;
    craterMaterial.uniforms.uAge.value = age;
    shockwaveMaterial.uniforms.uAge.value = age;
    debrisMat.uniforms.uAge.value = age;
    aftermathSparksMat.uniforms.uTime.value = simTime;
    aftermathSparksMat.uniforms.uAge.value = age;
    aftermathSmokeMat.uniforms.uTime.value = simTime;
    aftermathSmokeMat.uniforms.uAge.value = age;

    const flareFade = Math.max(0, 1.0 - age / 1.2);
    impactFlareSprite.material.opacity = flareFade * flareFade;
    const flareScale = 3.5 + (1.0 - flareFade) * 12.0;
    impactFlareSprite.scale.set(flareScale, flareScale, 1);
  }

  function setAftermathOpacity(alpha) {
    const a = Math.max(0, Math.min(1, alpha));
    craterMaterial.uniforms.uOpacity.value = a;
    aftermathSparksMat.uniforms.uOpacity.value = a;
    aftermathSmokeMat.uniforms.uOpacity.value = a;
    if (a <= 0.005) {
      impactFlareSprite.material.opacity = 0;
    }
  }

  return {
    spaceGroup,
    earthGroup,
    meteorGroup,
    capsuleMount,
    flameEffectsGroup,
    impactGroup,
    setFlameOpacity,
    setAftermathOpacity,
    setPixelRatio,
    updateClocks,
    updateCrater
  };
}
