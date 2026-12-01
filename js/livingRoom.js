import * as THREE from 'three';
import { createGirlRig, updateGirlAnimation } from './girl.js';

let activeLivingRoomInstance = null;

function createRadialGlowTexture(stops) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (let i = 0; i < stops.length; i++) {
    grad.addColorStop(stops[i][0], stops[i][1]);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function fastHash3(ix, iy, iz) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 1274126177);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295.0;
}

function valueNoise3D(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3.0 - 2.0 * fx);
  const uy = fy * fy * (3.0 - 2.0 * fy);
  const uz = fz * fz * (3.0 - 2.0 * fz);

  const n000 = fastHash3(ix, iy, iz),     n100 = fastHash3(ix + 1, iy, iz);
  const n010 = fastHash3(ix, iy + 1, iz), n110 = fastHash3(ix + 1, iy + 1, iz);
  const n001 = fastHash3(ix, iy, iz + 1), n101 = fastHash3(ix + 1, iy, iz + 1);
  const n011 = fastHash3(ix, iy + 1, iz + 1), n111 = fastHash3(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux, nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux, nx11 = n011 + (n111 - n011) * ux;
  return (nx00 + (nx10 - nx00) * uy) + ((nx01 + (nx11 - nx01) * uy) - (nx00 + (nx10 - nx00) * uy)) * uz;
}

function fbm3D(x, y, z, octaves) {
  let value = 0.0, amp = 0.5, freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise3D(x * freq, y * freq, z * freq);
    freq *= 2.05;
    amp *= 0.5;
  }
  return value;
}

/**
 * Builds the 3D Cozy Living Room Scene ported cleanly from tv.html to Three.js r160:
 * - Zero real-time shadow maps (lightweight radial contact-shadow planes instead)
 * - Fast GPU procedural Earth inside the TV RenderTarget (no slow CPU pixel loops -> <5ms init)
 * - Capped mobile TV RenderTarget (512x288 mobile, 768x432 desktop) & throttled ~7 FPS HUD
 * - Stage 4 earthquake shake, orange window shockwave flash, TV static glitch & startled girl reaction
 */
export function createLivingRoomScene(renderer, isLowEndMobile = false) {
  const livingRoomScene = new THREE.Scene();
  livingRoomScene.background = new THREE.Color(0x0b0a10);

  const width = window.innerWidth || 390;
  const height = window.innerHeight || 844;
  const initAspect = width / Math.max(height, 1);

  const livingRoomCamera = new THREE.PerspectiveCamera(42, initAspect, 0.08, 100);

  function createEveningRoomEnvMap() {
    const w = isLowEndMobile ? 256 : 512;
    const h = isLowEndMobile ? 128 : 256;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.save();
    ctx.setTransform(w / 512, 0, 0, h / 256, 0, 0);

    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.0, '#2e2438');
    g.addColorStop(0.45, '#594235');
    g.addColorStop(0.55, '#2b2019');
    g.addColorStop(1.0, '#141016');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);

    ctx.fillStyle = '#ffd296';
    ctx.beginPath();
    ctx.arc(110, 90, 32, 0, Math.PI * 2);
    ctx.fill();

    const tvGrad = ctx.createLinearGradient(280, 90, 410, 155);
    tvGrad.addColorStop(0, '#4ea6ff');
    tvGrad.addColorStop(0.6, '#ffffff');
    tvGrad.addColorStop(1, '#ff7b24');
    ctx.fillStyle = tvGrad;
    ctx.fillRect(280, 90, 130, 65);
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  livingRoomScene.environment = createEveningRoomEnvMap();

  // Lightweight evening lighting balanced for Three.js r160 PBR decay (cozy night mood, zero shadow maps)
  livingRoomScene.add(new THREE.HemisphereLight(0x7082b5, 0x2b1d15, 0.28));

  const roomKeyLight = new THREE.DirectionalLight(0xffdcb5, 0.34);
  roomKeyLight.position.set(2.2, 5.2, 2.4);
  livingRoomScene.add(roomKeyLight);

  const lampLight = new THREE.PointLight(0xffb463, 2.4, 9.5, 1.6);
  lampLight.position.set(-2.35, 2.05, 1.55);
  livingRoomScene.add(lampLight);

  const moonLight = new THREE.DirectionalLight(0x7aa6ff, 0.24);
  moonLight.position.set(-5.0, 2.8, 0.2);
  livingRoomScene.add(moonLight);

  // Orange shockwave flash light entering from left window during Stage 5
  const windowFlashLight = new THREE.PointLight(0xff8c32, 0.0, 12.0, 1.4);
  windowFlashLight.position.set(-3.2, 1.95, -0.2);
  livingRoomScene.add(windowFlashLight);

  const tvGlowLight = new THREE.PointLight(0x66aaff, 2.2, 9.0, 1.5);
  tvGlowLight.position.set(0, 1.48, -2.15);
  livingRoomScene.add(tvGlowLight);

  const makeMesh = (geo, mat) => new THREE.Mesh(geo, mat);

  // =========================================================================
  // LIVE 3D METEOR BROADCAST OFFSCREEN TARGET (GPU-SHADER EARTH = ZERO STALL)
  // =========================================================================
  const rtW = isLowEndMobile ? 512 : 768;
  const rtH = isLowEndMobile ? 288 : 432;
  const tvRenderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat
  });

  const tvScene = new THREE.Scene();
  tvScene.background = new THREE.Color(0x010207);
  const tvCamera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 300);
  tvCamera.position.set(0.8, 0.9, 26.5);
  tvCamera.lookAt(1.8, -0.8, 0);

  // Deep Space Stars inside TV
  (function buildTvStars() {
    const count = isLowEndMobile ? 650 : 1200;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 70 + Math.random() * 80;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = r * Math.cos(phi);
      const b = 0.55 + Math.random() * 0.45;
      col[i * 3] = 0.9 * b;
      col[i * 3 + 1] = 0.92 * b;
      col[i * 3 + 2] = 1.0 * b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    tvScene.add(new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.7,
      vertexColors: true,
      transparent: true,
      opacity: 0.92
    })));
  })();

  // Fast GPU Procedural Earth inside TV
  const TV_EARTH_POS = new THREE.Vector3(11.8, -6.5, -2.0);
  const TV_EARTH_RADIUS = 6.8;
  const TV_SUN_DIR = new THREE.Vector3(-0.72, 0.42, 0.55).normalize();

  const tvEarthGroup = new THREE.Group();
  tvEarthGroup.position.copy(TV_EARTH_POS);
  tvEarthGroup.rotation.z = 0.28;
  tvScene.add(tvEarthGroup);

  const tvEarthMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: TV_SUN_DIR },
      uMeteorPos: { value: new THREE.Vector3() },
      uFlash: { value: 0.0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalDir;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vLocalDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPosW = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uMeteorPos;
      uniform float uFlash;
      varying vec3 vLocalDir;
      varying vec3 vNormalW;
      varying vec3 vPosW;

      float h31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float vn(vec3 x) {
        vec3 i = floor(x), f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }
      float fbm(vec3 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 3; i++) { v += a * vn(p); p *= 2.06; a *= 0.5; }
        return v;
      }

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vPosW);
        vec3 p = normalize(vLocalDir);
        float elev = fbm(p * 2.1 + vec3(2.2, -1.0, 0.7)) * 0.82 + fbm(p * 6.0) * 0.18;
        float absLat = abs(p.y);

        vec3 albedo;
        if (absLat > 0.83) {
          albedo = vec3(0.78, 0.84, 0.90);
        } else if (elev < 0.505) {
          float c = pow(clamp(1.0 - (0.505 - elev) / 0.22, 0.0, 1.0), 3.0);
          albedo = mix(vec3(0.03, 0.12, 0.31), vec3(0.11, 0.36, 0.58), c);
        } else {
          float lh = clamp((elev - 0.505) / 0.34, 0.0, 1.0);
          albedo = mix(vec3(0.13, 0.34, 0.13), vec3(0.56, 0.50, 0.31), lh);
        }

        float cloud = smoothstep(0.50, 0.76, fbm(p * 4.0 + vec3(uTime * 0.02, 0.0, -uTime * 0.015)));
        float ndl = dot(N, normalize(uSunDir));
        float day = smoothstep(-0.15, 0.25, ndl);
        vec3 baseLit = albedo * (0.06 + 0.92 * max(ndl, 0.0)) * mix(0.24, 1.0, day);
        vec3 lit = mix(baseLit, vec3(0.82, 0.87, 0.93) * (0.08 + 0.82 * day), cloud * 0.62);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
        lit += vec3(0.24, 0.58, 0.95) * fresnel * (0.20 + 0.65 * day);

        vec3 toM = uMeteorPos - vPosW;
        float d = length(toM);
        float mLit = max(dot(N, toM / max(d, 0.01)), 0.0) / (1.0 + 0.025 * d * d);
        lit += vec3(2.0, 0.78, 0.22) * mLit * (1.5 + uFlash * 4.2);
        gl_FragColor = vec4(clamp(lit, 0.0, 0.98), 1.0);
      }
    `
  });
  const tvEarthMesh = new THREE.Mesh(
    new THREE.SphereGeometry(TV_EARTH_RADIUS, isLowEndMobile ? 28 : 40, isLowEndMobile ? 20 : 30),
    tvEarthMat
  );
  tvEarthGroup.add(tvEarthMesh);

  // Blazing Meteor Streaking Toward Earth inside TV
  const TV_TRAJ_START = new THREE.Vector3(-13.5, 8.2, 1.4);
  const TV_TRAJ_IMPACT = new THREE.Vector3(6.2, -3.1, -0.5);
  const TV_TRAJ_DIR = new THREE.Vector3().subVectors(TV_TRAJ_IMPACT, TV_TRAJ_START).normalize();

  const tvMeteorGroup = new THREE.Group();
  tvMeteorGroup.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), TV_TRAJ_DIR);
  tvScene.add(tvMeteorGroup);

  const rockGeo = new THREE.IcosahedronGeometry(1.42, isLowEndMobile ? 2 : 3);
  const rp = rockGeo.attributes.position;
  const rv = new THREE.Vector3(), rdir = new THREE.Vector3();
  for (let i = 0; i < rp.count; i++) {
    rv.fromBufferAttribute(rp, i);
    rdir.copy(rv).normalize();
    const n = (fbm3D(rdir.x * 2.0 + 4.0, rdir.y * 2.0, rdir.z * 2.0 - 2.0, 3) - 0.5) * 0.6;
    rv.copy(rdir).multiplyScalar(1.42 * (1.0 + n * 0.45));
    rp.setXYZ(i, rv.x, rv.y, rv.z);
  }
  rockGeo.computeVertexNormals();

  const tvMeteorMat = new THREE.ShaderMaterial({
    uniforms: { uTravelDir: { value: TV_TRAJ_DIR }, uOpacity: { value: 1.0 } },
    transparent: true,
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
      uniform vec3 uTravelDir;
      uniform float uOpacity;
      varying vec3 vN;
      varying vec3 vW;
      void main() {
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vW);
        float front = max(dot(N, normalize(uTravelDir)), 0.0);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);
        vec3 rock = vec3(0.08, 0.07, 0.07) + vec3(0.22, 0.14, 0.10) * front;
        vec3 rimFire = vec3(2.0, 0.72, 0.14) * fresnel * smoothstep(0.0, 0.85, front) * 1.4;
        gl_FragColor = vec4(rock + rimFire, uOpacity);
      }
    `
  });
  const tvMeteorRock = new THREE.Mesh(rockGeo, tvMeteorMat);
  tvMeteorGroup.add(tvMeteorRock);

  function makeTvTailCone(len, rFront, rBack, colA, colB, opacity) {
    const geo = new THREE.CylinderGeometry(rFront, rBack, len, isLowEndMobile ? 16 : 24, 8, true);
    geo.rotateZ(-Math.PI / 2);
    geo.translate(-len * 0.5, 0, 0);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uColA: { value: new THREE.Color(colA) },
        uColB: { value: new THREE.Color(colB) },
        uOpacity: { value: opacity }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vW;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vW = wp.xyz;
          vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColA;
        uniform vec3 uColB;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vW;
        void main() {
          vec3 V = normalize(cameraPosition - vW);
          float soft = pow(abs(dot(normalize(vN), V)), 1.25);
          float wave = 0.72 + 0.28 * sin(vUv.y * 18.0 - uTime * 9.0 + vUv.x * 12.0);
          float along = pow(vUv.y, 1.75) * smoothstep(1.0, 0.88, vUv.y);
          vec3 col = mix(uColB, uColA, smoothstep(0.15, 0.88, vUv.y));
          float a = soft * along * wave * uOpacity;
          gl_FragColor = vec4(col * a * 1.4, a);
        }
      `
    });
    return { mesh: new THREE.Mesh(geo, mat), mat, baseOpacity: opacity };
  }

  const tvTailCore = makeTvTailCone(14.5, 1.05, 0.25, '#ffffff', '#ffae52', 0.92);
  tvTailCore.mesh.position.x = -0.6;
  tvMeteorGroup.add(tvTailCore.mesh);

  const tvTailFire = makeTvTailCone(22.0, 1.55, 1.95, '#ff9436', '#a82208', 0.78);
  tvTailFire.mesh.position.set(-0.4, 0.12, 0);
  tvMeteorGroup.add(tvTailFire.mesh);

  const tvTailIon = makeTvTailCone(28.0, 1.85, 3.6, '#5cb8ff', '#3a1db5', 0.65);
  tvTailIon.mesh.position.set(-0.6, -0.18, 0);
  tvMeteorGroup.add(tvTailIon.mesh);

  const tvBowGlowTex = createRadialGlowTexture([
    [0.0, 'rgba(255,245,220,0.95)'],
    [0.28, 'rgba(255,140,45,0.65)'],
    [0.62, 'rgba(200,60,10,0.18)'],
    [1.0, 'rgba(0,0,0,0.0)']
  ]);
  const tvWakeGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tvBowGlowTex,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.75
  }));
  tvWakeGlow.scale.set(5.4, 4.4, 1);
  tvWakeGlow.position.set(-1.35, 0, 0);
  tvMeteorGroup.add(tvWakeGlow);

  const tvImpactFlash = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tvBowGlowTex,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.0
  }));
  tvImpactFlash.position.copy(TV_TRAJ_IMPACT);
  tvScene.add(tvImpactFlash);

  // Throttled Broadcast HUD Canvas (6-7 FPS refresh)
  const tvHudCanvas = document.createElement('canvas');
  tvHudCanvas.width = rtW;
  tvHudCanvas.height = rtH;
  const tvHudCtx = tvHudCanvas.getContext('2d');
  const tvHudTex = new THREE.CanvasTexture(tvHudCanvas);
  tvHudTex.colorSpace = THREE.SRGBColorSpace;

  function updateTvBroadcastHud(progress, timeSec) {
    const ctx = tvHudCtx;
    ctx.save();
    ctx.setTransform(rtW / 1024, 0, 0, rtH / 576, 0, 0);
    ctx.clearRect(0, 0, 1024, 576);

    ctx.fillStyle = 'rgba(215, 28, 36, 0.94)';
    ctx.fillRect(28, 24, 108, 36);
    if (Math.sin(timeSec * 5.0) > -0.2) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(48, 42, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Inter, sans-serif';
    ctx.fillText('LIVE', 64, 49);

    ctx.fillStyle = 'rgba(10, 18, 34, 0.82)';
    ctx.fillRect(142, 24, 215, 36);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 17px Inter, sans-serif';
    ctx.fillText('ORBITAL NEWS 24', 156, 48);

    const distKm = Math.max(120, Math.floor((1.0 - progress) * 285000));
    ctx.fillStyle = 'rgba(10, 18, 34, 0.78)';
    ctx.fillRect(725, 24, 270, 58);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.4)';
    ctx.lineWidth = 2;
    ctx.strokeRect(725, 24, 270, 58);
    ctx.fillStyle = '#fb923c';
    ctx.font = 'bold 15px Inter, sans-serif';
    ctx.fillText('METEOR TRAJECTORY LOCK', 740, 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 16px Inter, sans-serif';
    ctx.fillText(`DIST: ${distKm.toLocaleString()} KM`, 740, 70);

    ctx.fillStyle = 'rgba(185, 24, 28, 0.95)';
    ctx.fillRect(0, 498, 225, 44);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Inter, sans-serif';
    ctx.fillText('BREAKING NEWS', 26, 527);

    ctx.fillStyle = 'rgba(12, 16, 28, 0.88)';
    ctx.fillRect(225, 498, 799, 44);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 19px Inter, sans-serif';
    ctx.fillText('BLAZING METEOR FROM DEEP SPACE TARGETING EARTH', 246, 527);

    ctx.fillStyle = 'rgba(234, 88, 12, 0.92)';
    ctx.fillRect(0, 542, 1024, 34);
    ctx.fillStyle = '#fff7ed';
    ctx.font = '600 15px Inter, sans-serif';
    const tickerMsg = 'SPACE AGENCY ALERT: LARGE CRAGGY METEOR DETECTED ENTERING EARTH APPROACH VECTOR  •  WATCH LIVE ORBITAL TRACKING  •  ';
    const offset = (timeSec * 85) % 900;
    ctx.fillText(tickerMsg + tickerMsg, 24 - offset, 564);

    ctx.restore();
    tvHudTex.needsUpdate = true;
  }

  // =========================================================================
  // COZY 3D LIVING ROOM ENVIRONMENT
  // =========================================================================
  function createWoodFloorTexture() {
    const size = isLowEndMobile ? 256 : 512;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    ctx.save();
    ctx.setTransform(size / 512, 0, 0, size / 512, 0, 0);
    ctx.fillStyle = '#6b4932';
    ctx.fillRect(0, 0, 512, 512);

    const plankH = 64;
    for (let row = 0; row < 8; row++) {
      const y = row * plankH;
      const tone = (row % 3 - 1) * 10;
      ctx.fillStyle = `rgb(${112 + tone}, ${77 + tone}, ${52 + tone})`;
      ctx.fillRect(0, y, 512, plankH - 2);
      ctx.fillStyle = 'rgba(35, 20, 12, 0.35)';
      ctx.fillRect(0, y + plankH - 2, 512, 2);
      for (let g = 0; g < 12; g++) {
        ctx.fillStyle = 'rgba(48, 28, 16, 0.08)';
        ctx.fillRect(0, y + Math.random() * plankH, 512, 2);
      }
      const seamX = ((row * 173 + 90) % 440) + 36;
      ctx.fillStyle = 'rgba(30, 18, 10, 0.35)';
      ctx.fillRect(seamX, y, 2, plankH);
    }
    ctx.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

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
        const v = ((x + y) / step) % 2 === 0 ? 150 : 108;
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, step, step);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    return tex;
  }

  const clothBump = createWovenClothBumpMap();
  const roomShadowTex = createRadialGlowTexture([
    [0.0, 'rgba(6, 5, 8, 0.56)'],
    [0.55, 'rgba(6, 5, 8, 0.24)'],
    [1.0, 'rgba(0, 0, 0, 0.0)']
  ]);
  const roomShadowMat = new THREE.MeshBasicMaterial({
    map: roomShadowTex,
    transparent: true,
    opacity: 0.78,
    depthWrite: false
  });

  const roomMats = {
    floor: new THREE.MeshStandardMaterial({ map: createWoodFloorTexture(), roughness: 0.62, metalness: 0.05 }),
    wall: new THREE.MeshStandardMaterial({ color: 0xe6dcd0, roughness: 0.92, side: THREE.FrontSide }),
    wallAccent: new THREE.MeshStandardMaterial({ color: 0xd7c9b8, roughness: 0.90, side: THREE.FrontSide }),
    ceiling: new THREE.MeshStandardMaterial({ color: 0xf0e9e0, roughness: 0.95, side: THREE.FrontSide }),
    baseboard: new THREE.MeshStandardMaterial({ color: 0xf4eee6, roughness: 0.72 }),
    rug: new THREE.MeshStandardMaterial({ color: 0xd8c7b4, bumpMap: clothBump, bumpScale: 0.008, roughness: 0.95 }),
    sofaFabric: new THREE.MeshStandardMaterial({ color: 0x5f6b64, bumpMap: clothBump, bumpScale: 0.009, roughness: 0.92 }),
    pillowA: new THREE.MeshStandardMaterial({ color: 0xc87d55, bumpMap: clothBump, bumpScale: 0.007, roughness: 0.88 }),
    pillowB: new THREE.MeshStandardMaterial({ color: 0xe8d7c0, bumpMap: clothBump, bumpScale: 0.007, roughness: 0.88 }),
    oakWood: new THREE.MeshStandardMaterial({ color: 0x8d5e3b, roughness: 0.58, metalness: 0.04 }),
    darkWood: new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 0.55 }),
    tvBezel: new THREE.MeshStandardMaterial({ color: 0x121318, roughness: 0.25, metalness: 0.4 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xd4ae6a, roughness: 0.28, metalness: 0.85 }),
    lampShade: new THREE.MeshStandardMaterial({
      color: 0xfff0d4,
      emissive: 0xffa64d,
      emissiveIntensity: 0.78,
      roughness: 0.85,
      side: THREE.DoubleSide
    }),
    ceramic: new THREE.MeshStandardMaterial({ color: 0xf4ede4, roughness: 0.32 }),
    plantLeaf: new THREE.MeshStandardMaterial({ color: 0x3b6e44, roughness: 0.65, side: THREE.DoubleSide })
  };

  const ROOM_W = 7.4;
  const ROOM_D = 6.8;
  const ROOM_H = 3.8;
  const roomGroup = new THREE.Group();
  livingRoomScene.add(roomGroup);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), roomMats.floor);
  floor.rotation.x = -Math.PI / 2;
  roomGroup.add(floor);

  const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_H), roomMats.wallAccent);
  frontWall.position.set(0, ROOM_H / 2, -ROOM_D / 2);
  roomGroup.add(frontWall);

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_H), roomMats.wall);
  backWall.position.set(0, ROOM_H / 2, ROOM_D / 2);
  backWall.rotation.y = Math.PI;
  roomGroup.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_D, ROOM_H), roomMats.wall);
  leftWall.position.set(-ROOM_W / 2, ROOM_H / 2, 0);
  leftWall.rotation.y = Math.PI / 2;
  roomGroup.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_D, ROOM_H), roomMats.wall);
  rightWall.position.set(ROOM_W / 2, ROOM_H / 2, 0);
  rightWall.rotation.y = -Math.PI / 2;
  roomGroup.add(rightWall);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), roomMats.ceiling);
  ceiling.position.set(0, ROOM_H, 0);
  ceiling.rotation.x = Math.PI / 2;
  roomGroup.add(ceiling);

  for (let i = -9; i <= 9; i++) {
    const slat = makeMesh(new THREE.BoxGeometry(0.08, 2.7, 0.04), roomMats.oakWood);
    slat.position.set(i * 0.16, 1.55, -ROOM_D / 2 + 0.03);
    roomGroup.add(slat);
  }

  const rug = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.025, 2.7), roomMats.rug);
  rug.position.set(0, 0.0125, 0.2);
  roomGroup.add(rug);

  // Night Sky Window on Left Wall (-X)
  const winGroup = new THREE.Group();
  winGroup.position.set(-ROOM_W / 2 + 0.03, 1.95, -0.2);
  winGroup.rotation.y = Math.PI / 2;
  roomGroup.add(winGroup);

  const nc = document.createElement('canvas');
  nc.width = 128; nc.height = 128;
  const nctx = nc.getContext('2d');
  const ng = nctx.createLinearGradient(0, 0, 0, 128);
  ng.addColorStop(0, '#040818');
  ng.addColorStop(1, '#12203f');
  nctx.fillStyle = ng;
  nctx.fillRect(0, 0, 128, 128);
  for (let s = 0; s < 40; s++) {
    nctx.fillStyle = `rgba(255,255,255,${0.45 + Math.random() * 0.55})`;
    nctx.fillRect(Math.random() * 128, Math.random() * 128, 1.5, 1.5);
  }
  nctx.fillStyle = '#fff5d6';
  nctx.beginPath(); nctx.arc(95, 31, 9, 0, Math.PI * 2); nctx.fill();
  nctx.fillStyle = '#070e23';
  nctx.beginPath(); nctx.arc(99, 28, 8, 0, Math.PI * 2); nctx.fill();

  const winTex = new THREE.CanvasTexture(nc);
  winTex.colorSpace = THREE.SRGBColorSpace;
  const winPaneMat = new THREE.MeshBasicMaterial({ map: winTex, color: new THREE.Color(0xffffff) });
  winGroup.add(new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.55), winPaneMat));

  // Window flash overlay plane for bright orange outdoor explosion wave
  const winFlashMat = new THREE.MeshBasicMaterial({
    color: 0xffa44d,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const winFlashPane = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.55), winFlashMat);
  winFlashPane.position.z = 0.01;
  winGroup.add(winFlashPane);

  const fTop = makeMesh(new THREE.BoxGeometry(1.9, 0.08, 0.08), roomMats.baseboard); fTop.position.set(0, 0.78, 0.02); winGroup.add(fTop);
  const fBot = makeMesh(new THREE.BoxGeometry(1.98, 0.09, 0.14), roomMats.baseboard); fBot.position.set(0, -0.78, 0.04); winGroup.add(fBot);
  const fL = makeMesh(new THREE.BoxGeometry(0.08, 1.62, 0.08), roomMats.baseboard); fL.position.set(-0.91, 0, 0.02); winGroup.add(fL);
  const fR = makeMesh(new THREE.BoxGeometry(0.08, 1.62, 0.08), roomMats.baseboard); fR.position.set(0.91, 0, 0.02); winGroup.add(fR);
  const mullV = makeMesh(new THREE.BoxGeometry(0.04, 1.56, 0.05), roomMats.baseboard); mullV.position.set(0, 0, 0.02); winGroup.add(mullV);
  const mullH = makeMesh(new THREE.BoxGeometry(1.76, 0.04, 0.05), roomMats.baseboard); mullH.position.set(0, 0, 0.02); winGroup.add(mullH);

  // TV Console & Widescreen 4K TV (single composite shader supporting live RT + HUD + Glitch scanlines)
  const tvConsoleBasePos = new THREE.Vector3(0, 0, -ROOM_D / 2 + 0.42);
  const tvConsole = new THREE.Group();
  tvConsole.position.copy(tvConsoleBasePos);
  roomGroup.add(tvConsole);

  const cabinet = makeMesh(new THREE.BoxGeometry(2.85, 0.46, 0.56), roomMats.darkWood);
  cabinet.position.y = 0.35;
  tvConsole.add(cabinet);
  [[-1.28, -0.2], [1.28, -0.2], [-1.28, 0.2], [1.28, 0.2]].forEach(([lx, lz]) => {
    const leg = makeMesh(new THREE.CylinderGeometry(0.025, 0.018, 0.14, 10), roomMats.brass);
    leg.position.set(lx, 0.07, lz);
    tvConsole.add(leg);
  });

  const soundbar = makeMesh(new THREE.BoxGeometry(1.35, 0.07, 0.11), roomMats.tvBezel);
  soundbar.position.set(0, 0.615, 0.14);
  tvConsole.add(soundbar);
  const tvBase = makeMesh(new THREE.BoxGeometry(0.68, 0.03, 0.26), roomMats.tvBezel);
  tvBase.position.set(0, 0.595, -0.05);
  tvConsole.add(tvBase);
  const tvNeck = makeMesh(new THREE.BoxGeometry(0.16, 0.28, 0.06), roomMats.tvBezel);
  tvNeck.position.set(0, 0.72, -0.08);
  tvConsole.add(tvNeck);

  const tvBody = makeMesh(new THREE.BoxGeometry(2.68, 1.54, 0.07), roomMats.tvBezel);
  tvBody.position.set(0, 1.56, -0.06);
  tvConsole.add(tvBody);

  const tvScreenMat = new THREE.ShaderMaterial({
    uniforms: {
      uSceneMap: { value: tvRenderTarget.texture },
      uHudMap: { value: tvHudTex },
      uTime: { value: 0 },
      uGlitch: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSceneMap;
      uniform sampler2D uHudMap;
      uniform float uTime;
      uniform float uGlitch;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 uv = vUv;
        if (uGlitch > 0.005) {
          float line = floor(uv.y * 28.0 + uTime * 30.0);
          float tear = (hash21(vec2(line, floor(uTime * 24.0))) - 0.5) * 0.18 * uGlitch;
          uv.x = clamp(uv.x + tear, 0.0, 1.0);
        }
        vec4 bg = texture2D(uSceneMap, uv);
        vec4 hud = texture2D(uHudMap, uv);
        vec3 col = mix(bg.rgb, hud.rgb, hud.a);

        if (uGlitch > 0.005) {
          float rgbOff = 0.018 * uGlitch;
          float rShift = texture2D(uSceneMap, vec2(clamp(uv.x + rgbOff, 0.0, 1.0), uv.y)).r;
          float bShift = texture2D(uSceneMap, vec2(clamp(uv.x - rgbOff, 0.0, 1.0), uv.y)).b;
          col.r = mix(col.r, rShift, 0.75 * uGlitch);
          col.b = mix(col.b, bShift, 0.75 * uGlitch);
          float scan = 0.85 + 0.15 * sin(uv.y * 220.0 + uTime * 40.0);
          float snow = hash21(uv * 160.0 + vec2(uTime * 19.0));
          col = col * scan + vec3(snow * 0.55) * uGlitch * step(0.55, fract(uv.y * 6.0 + uTime * 11.0));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 1.44), tvScreenMat);
  tvScreen.position.set(0, 1.56, -0.020);
  tvConsole.add(tvScreen);

  const powerLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.012, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x34d399 })
  );
  powerLed.position.set(1.22, 0.81, -0.02);
  tvConsole.add(powerLed);

  // Cozy Plush 3-Seater Sofa (pushed slightly deeper so zero dress/body clipping)
  const sofaGroup = new THREE.Group();
  sofaGroup.position.set(0, 0, 1.72);
  roomGroup.add(sofaGroup);

  const sofaShadow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.45), roomShadowMat);
  sofaShadow.rotation.x = -Math.PI / 2;
  sofaShadow.position.set(0, 0.028, 0);
  sofaGroup.add(sofaShadow);

  const sofaBase = makeMesh(new THREE.BoxGeometry(2.75, 0.20, 1.02), roomMats.darkWood);
  sofaBase.position.y = 0.20;
  sofaGroup.add(sofaBase);
  [[-1.25, -0.42], [1.25, -0.42], [-1.25, 0.42], [1.25, 0.42]].forEach(([sx, sz]) => {
    const sLeg = makeMesh(new THREE.CylinderGeometry(0.032, 0.022, 0.12, 10), roomMats.darkWood);
    sLeg.position.set(sx, 0.06, sz);
    sofaGroup.add(sLeg);
  });

  for (let c = -1; c <= 1; c++) {
    const cushion = makeMesh(new THREE.BoxGeometry(0.84, 0.20, 0.90), roomMats.sofaFabric);
    cushion.position.set(c * 0.85, 0.39, -0.04);
    sofaGroup.add(cushion);
  }
  const backFrame = makeMesh(new THREE.BoxGeometry(2.75, 0.72, 0.22), roomMats.sofaFabric);
  backFrame.position.set(0, 0.72, 0.44);
  sofaGroup.add(backFrame);
  for (let c = -1; c <= 1; c++) {
    const bCush = makeMesh(new THREE.BoxGeometry(0.82, 0.56, 0.16), roomMats.sofaFabric);
    bCush.position.set(c * 0.84, 0.74, 0.32);
    bCush.rotation.x = -0.12;
    sofaGroup.add(bCush);
  }
  [-1.36, 1.36].forEach((ax) => {
    const arm = makeMesh(new THREE.BoxGeometry(0.24, 0.52, 1.04), roomMats.sofaFabric);
    arm.position.set(ax, 0.54, 0);
    sofaGroup.add(arm);
  });

  const pillowL = makeMesh(new THREE.BoxGeometry(0.34, 0.34, 0.13), roomMats.pillowA);
  pillowL.position.set(-1.02, 0.66, 0.12);
  pillowL.rotation.set(-0.22, 0.38, 0.12);
  sofaGroup.add(pillowL);

  const pillowR = makeMesh(new THREE.BoxGeometry(0.34, 0.34, 0.13), roomMats.pillowB);
  pillowR.position.set(0.96, 0.65, 0.12);
  pillowR.rotation.set(-0.18, -0.42, -0.10);
  sofaGroup.add(pillowR);

  // Low Oak Coffee Table + Contact Shadow (generous clearance ahead of knees)
  const tableBasePos = new THREE.Vector3(0, 0, -0.26);
  const tableGroup = new THREE.Group();
  tableGroup.position.copy(tableBasePos);
  roomGroup.add(tableGroup);

  const tableShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.05), roomShadowMat);
  tableShadow.rotation.x = -Math.PI / 2;
  tableShadow.position.y = 0.028;
  tableGroup.add(tableShadow);

  const tableTop = makeMesh(new THREE.BoxGeometry(1.42, 0.06, 0.72), roomMats.oakWood);
  tableTop.position.y = 0.40;
  tableGroup.add(tableTop);
  [[-0.60, -0.26], [0.60, -0.26], [-0.60, 0.26], [0.60, 0.26]].forEach(([tx, tz]) => {
    const tLeg = makeMesh(new THREE.CylinderGeometry(0.025, 0.018, 0.38, 10), roomMats.darkWood);
    tLeg.position.set(tx, 0.19, tz);
    tableGroup.add(tLeg);
  });

  const mug = makeMesh(new THREE.CylinderGeometry(0.055, 0.048, 0.10, 14), roomMats.ceramic);
  mug.position.set(-0.34, 0.48, 0.08);
  tableGroup.add(mug);

  const bowl = makeMesh(new THREE.CylinderGeometry(0.13, 0.075, 0.10, 14), roomMats.pillowA);
  bowl.position.set(0.26, 0.48, -0.02);
  tableGroup.add(bowl);
  const popMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, roughness: 0.9 });
  for (let p = 0; p < (isLowEndMobile ? 8 : 12); p++) {
    const a = (p / 10) * Math.PI * 2;
    const r = 0.03 + (p % 3) * 0.03;
    const puff = makeMesh(new THREE.SphereGeometry(0.024, 6, 6), popMat);
    puff.position.set(0.26 + Math.cos(a) * r, 0.53 + (p % 2) * 0.018, -0.02 + Math.sin(a) * r);
    tableGroup.add(puff);
  }

  // Floor Lamp (Left of Sofa)
  const lampBasePos = new THREE.Vector3(-2.35, 0, 1.55);
  const lampGroup = new THREE.Group();
  lampGroup.position.copy(lampBasePos);
  roomGroup.add(lampGroup);

  const lampShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), roomShadowMat);
  lampShadow.rotation.x = -Math.PI / 2;
  lampShadow.position.y = 0.02;
  lampGroup.add(lampShadow);

  const lampBase = makeMesh(new THREE.CylinderGeometry(0.22, 0.24, 0.04, 16), roomMats.brass);
  lampBase.position.y = 0.02;
  lampGroup.add(lampBase);
  const lampPole = makeMesh(new THREE.CylinderGeometry(0.02, 0.022, 1.95, 10), roomMats.brass);
  lampPole.position.y = 1.0;
  lampGroup.add(lampPole);
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.34, 0.36, 18, 1, true), roomMats.lampShade);
  lampShade.position.y = 2.02;
  lampGroup.add(lampShade);

  // Potted Indoor Plant (Front-Right Corner)
  const plantGroup = new THREE.Group();
  plantGroup.position.set(2.45, 0, -2.25);
  roomGroup.add(plantGroup);

  const plantShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.78), roomShadowMat);
  plantShadow.rotation.x = -Math.PI / 2;
  plantShadow.position.y = 0.02;
  plantGroup.add(plantShadow);

  const pot = makeMesh(new THREE.CylinderGeometry(0.24, 0.18, 0.42, 14), roomMats.ceramic);
  pot.position.y = 0.21;
  plantGroup.add(pot);
  const leafCount = isLowEndMobile ? 6 : 9;
  for (let l = 0; l < leafCount; l++) {
    const angle = (l / leafCount) * Math.PI * 2;
    const stemLen = 0.55 + (l % 3) * 0.22;
    const leafGrp = new THREE.Group();
    leafGrp.position.set(0, 0.38, 0);
    leafGrp.rotation.y = angle;
    leafGrp.rotation.z = 0.35 + (l % 3) * 0.15;
    const stem = makeMesh(new THREE.CylinderGeometry(0.012, 0.015, stemLen, 6), roomMats.plantLeaf);
    stem.position.y = stemLen * 0.5;
    leafGrp.add(stem);
    const leafGeo = new THREE.SphereGeometry(0.16, 10, 8);
    leafGeo.scale(1.0, 1.4, 0.14);
    const leaf = makeMesh(leafGeo, roomMats.plantLeaf);
    leaf.position.y = stemLen;
    leaf.rotation.x = 0.45;
    leafGrp.add(leaf);
    plantGroup.add(leafGrp);
  }

  // Seated Girl Rig framed cleanly lower-left so 100% of TV LIVE/Breaking News stays visible
  const seatedGirl = createGirlRig(livingRoomScene, isLowEndMobile, {
    initiallyVisible: true,
    withRemote: true,
    showShadow: false
  });
  seatedGirl.root.position.set(-0.22, 0.44, 1.48);
  seatedGirl.root.rotation.y = Math.PI;

  const LOCKED_CAM_POS = new THREE.Vector3(1.15, 1.95, 3.25);
  const LOCKED_CAM_TARGET = new THREE.Vector3(-0.10, 1.38, -1.65);
  const ZOOM_CAM_POS = new THREE.Vector3(0.06, 1.56, -0.35);
  const ZOOM_CAM_TARGET = new THREE.Vector3(0.0, 1.56, -3.10);

  const tmpCamPos = new THREE.Vector3();
  const tmpCamTarget = new THREE.Vector3();
  const tvMeteorPos = new THREE.Vector3();

  livingRoomCamera.position.copy(LOCKED_CAM_POS);
  livingRoomCamera.lookAt(LOCKED_CAM_TARGET);

  function resize(aspect) {
    const a = Math.max(0.35, aspect);
    livingRoomCamera.aspect = a;
    livingRoomCamera.fov = a < 0.85 ? THREE.MathUtils.clamp(44 + (0.85 - a) * 48, 44, 65) : 42;
    livingRoomCamera.updateProjectionMatrix();
  }
  resize(initAspect);

  let meteorProgress = 0.25;
  let hudUpdateAccum = 0.2;
  const METEOR_LOOP_SEC = 14.0;

  function setProgress(p) {
    meteorProgress = ((p % 1) + 1) % 1;
  }

  function update(dt, simTime, isShaking = false, shakeIntensity = 0, options = {}) {
    const zoomT = options.zoomT || 0;
    const windowFlash = options.windowFlash || 0;
    const tvGlitch = options.tvGlitch || 0;
    const startled = Boolean(options.startled);

    meteorProgress = (meteorProgress + dt / METEOR_LOOP_SEC) % 1.0;
    const eased = Math.pow(meteorProgress, 1.18);
    tvMeteorPos.lerpVectors(TV_TRAJ_START, TV_TRAJ_IMPACT, eased);
    tvMeteorGroup.position.copy(tvMeteorPos);

    tvMeteorRock.rotation.x += dt * 0.45;
    tvMeteorRock.rotation.y += dt * 0.62;
    tvEarthMesh.rotation.y += dt * 0.05;

    const fadeIn = Math.min(meteorProgress / 0.07, 1.0);
    const fadeOut = meteorProgress > 0.91 ? Math.max(0, 1.0 - (meteorProgress - 0.91) / 0.06) : 1.0;
    const vis = fadeIn * fadeOut;

    let flash = 0.0;
    if (meteorProgress > 0.89) {
      flash = Math.sin(((meteorProgress - 0.89) / 0.11) * Math.PI);
      tvImpactFlash.material.opacity = flash * 0.95;
      const sc = 1.5 + flash * 11.5;
      tvImpactFlash.scale.set(sc, sc, 1);
    } else {
      tvImpactFlash.material.opacity = 0.0;
    }

    tvMeteorMat.uniforms.uOpacity.value = vis;
    tvTailCore.mat.uniforms.uTime.value = simTime;
    tvTailCore.mat.uniforms.uOpacity.value = tvTailCore.baseOpacity * vis;
    tvTailFire.mat.uniforms.uTime.value = simTime;
    tvTailFire.mat.uniforms.uOpacity.value = tvTailFire.baseOpacity * vis;
    tvTailIon.mat.uniforms.uTime.value = simTime;
    tvTailIon.mat.uniforms.uOpacity.value = tvTailIon.baseOpacity * vis;
    tvWakeGlow.material.opacity = 0.75 * vis;

    tvEarthMat.uniforms.uTime.value = simTime;
    tvEarthMat.uniforms.uMeteorPos.value.copy(tvMeteorPos);
    tvEarthMat.uniforms.uFlash.value = flash;

    // Throttled TV broadcast HUD (~6.7 FPS for low-end mobile efficiency)
    hudUpdateAccum += dt;
    if (hudUpdateAccum >= 0.15) {
      hudUpdateAccum = 0;
      updateTvBroadcastHud(meteorProgress, simTime);
    }

    tvScreenMat.uniforms.uTime.value = simTime;
    tvScreenMat.uniforms.uGlitch.value = tvGlitch;

    const fireBlend = Math.min(1.0, meteorProgress * 0.85 + flash * 0.8);
    tvGlowLight.color.setRGB(
      0.42 + fireBlend * 0.58,
      0.62 + fireBlend * 0.08 - meteorProgress * 0.15,
      1.0 - fireBlend * 0.72
    );
    tvGlowLight.intensity = (1.35 + Math.sin(simTime * 8.0) * 0.08 + flash * 1.65) * (1.0 - tvGlitch * 0.45);

    // Orange shockwave flash entering from left window during Stage 4 earthquake
    if (windowFlash > 0.005) {
      moonLight.color.setRGB(
        THREE.MathUtils.lerp(0.48, 1.0, windowFlash),
        THREE.MathUtils.lerp(0.65, 0.52, windowFlash),
        THREE.MathUtils.lerp(1.0, 0.18, windowFlash)
      );
      moonLight.intensity = 0.34 + windowFlash * 3.1;
      windowFlashLight.intensity = windowFlash * 5.2;
      winFlashMat.opacity = windowFlash * 0.92;
    } else {
      moonLight.color.setHex(0x7aa6ff);
      moonLight.intensity = 0.34;
      windowFlashLight.intensity = 0.0;
      winFlashMat.opacity = 0.0;
    }

    // Earthquake camera shake + subtle furniture/lamp vibration
    tmpCamPos.lerpVectors(LOCKED_CAM_POS, ZOOM_CAM_POS, zoomT);
    tmpCamTarget.lerpVectors(LOCKED_CAM_TARGET, ZOOM_CAM_TARGET, zoomT);

    if (isShaking && shakeIntensity > 0.002) {
      const s = shakeIntensity;
      const jx = (Math.sin(simTime * 53.0) + Math.cos(simTime * 89.0)) * 0.055 * s;
      const jy = (Math.cos(simTime * 61.0) + Math.sin(simTime * 97.0)) * 0.048 * s;
      const jz = Math.sin(simTime * 71.0) * 0.025 * s;
      tmpCamPos.x += jx;
      tmpCamPos.y += jy;
      tmpCamPos.z += jz;
      tmpCamTarget.x += jx * 0.65;
      tmpCamTarget.y += jy * 0.65;

      tvConsole.position.set(tvConsoleBasePos.x + Math.sin(simTime * 68.0) * 0.022 * s, tvConsoleBasePos.y, tvConsoleBasePos.z);
      tvConsole.rotation.z = Math.cos(simTime * 59.0) * 0.016 * s;
      tableGroup.position.set(tableBasePos.x + Math.cos(simTime * 64.0) * 0.018 * s, Math.abs(Math.sin(simTime * 48.0)) * 0.014 * s, tableBasePos.z);
      lampGroup.rotation.z = Math.sin(simTime * 34.0) * 0.032 * s;
    } else {
      tvConsole.position.copy(tvConsoleBasePos);
      tvConsole.rotation.z = 0;
      tableGroup.position.copy(tableBasePos);
      lampGroup.rotation.z = 0;
    }

    livingRoomCamera.position.copy(tmpCamPos);
    livingRoomCamera.lookAt(tmpCamTarget);
    if (isShaking && shakeIntensity > 0.002) {
      livingRoomCamera.rotation.z += Math.sin(simTime * 67.0) * 0.035 * shakeIntensity;
    }

    updateGirlAnimation(
      seatedGirl,
      startled ? 'seated_startled' : 'seated_tv',
      simTime,
      dt,
      meteorProgress
    );
  }

  function render(targetRenderer = renderer) {
    if (!targetRenderer) return;
    targetRenderer.setRenderTarget(tvRenderTarget);
    targetRenderer.render(tvScene, tvCamera);
    targetRenderer.setRenderTarget(null);
    targetRenderer.render(livingRoomScene, livingRoomCamera);
  }

  updateTvBroadcastHud(meteorProgress, 0);

  const instance = {
    scene: livingRoomScene,
    camera: livingRoomCamera,
    seatedGirl,
    tvScreenMat,
    windowFlashLight,
    resize,
    setProgress,
    update,
    render
  };
  activeLivingRoomInstance = instance;
  return instance;
}

/**
 * Updates the Living Room scene (accepts either `(lr, dt, simTime, isShaking, shakeIntensity, opts)`
 * or `(dt, simTime, isShaking, shakeIntensity, opts)` targeting the active instance).
 */
export function updateLivingRoom(lrOrDt, dtOrSim, simOrShaking, isShakingOrIntensity, shakeIntensity, options) {
  if (typeof lrOrDt === 'number') {
    if (!activeLivingRoomInstance) return;
    activeLivingRoomInstance.update(
      lrOrDt,
      dtOrSim || 0,
      Boolean(simOrShaking),
      isShakingOrIntensity || 0,
      shakeIntensity || {}
    );
    return;
  }
  if (lrOrDt && typeof lrOrDt.update === 'function') {
    lrOrDt.update(
      dtOrSim,
      simOrShaking || 0,
      Boolean(isShakingOrIntensity),
      shakeIntensity || 0,
      options || {}
    );
  }
}
