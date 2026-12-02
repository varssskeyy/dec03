import * as THREE from 'three';
import { createMechanicalCapsule } from './capsule.js';
import { createVarenCharacter } from './varen.js';
import { createGirlRig, updateGirlAnimation } from './girl.js';
import { createSpaceAndImpact } from './spaceAndImpact.js';
import { createLivingRoomScene, updateLivingRoom } from './livingRoom.js';
import { createLandscapeGate } from './landscape-gate.js';
import { getMusicTime, navigateNextScene, notifySceneReady } from './beat-sync.js';

let landscapeBlocked = false;

// =========================================================================
// CONFIGURATION, EXACT COORDINATES & TIMING (STAGES 0 -> 8)
// =========================================================================
const ROAD_SPOT = { lat: 11.60324711, lng: 78.14672684 };
const SAT_TARGET = { lat: 11.6030564, lng: 78.14672637 };
const AERIAL_TARGET = { lat: 11.60353545, lng: 78.14720573 };
const AERIAL_HEADING = 58.13;
const AERIAL_TILT = 60;
const SV_HEADING = 279; // Facing left/west toward open roadside patch & tiled house
const SV_PITCH = 5;
const STORAGE_KEY = 'meteor_seq_gmaps_api_key';

const STAGE0_END = 5.4;  // 0:18.0 - 0:23.4: Living Room TV Broadcast Intro
const STAGE1_END = 9.8;  // 0:23.4 - 0:27.8: Deep Space -> Earth Atmospheric Entry
const STAGE2_END = 13.0; // 0:27.8 - 0:31.0: Label-Free Satellite Target Approach
const STAGE3_END = 16.0; // 0:31.0 - 0:34.0: Tilted Oblique Aerial View Dive
const STAGE4_IMPACT_OFFSET = 2.5; // Impact strikes crater right on the beat at 0:36.5!
const STAGE4_END = 19.6; // 0:34.0 - 0:37.6: Street View Steep Descent & Crater Impact
const STAGE5_END = 22.0; // 0:37.6 - 0:40.0: Living Room Shaky Earthquake Impact
const STAGE6_END = 26.8; // 0:40.0 - 0:44.8: Capsule Hatches & Enlarged VAREN Hops Out
const STAGE7_END = 28.0; // 0:44.8 - 0:46.0: Capsule Stealth Cloak -> Meets Girl right on 0:46 snare build
const STAGE8_END = 36.8; // 0:46.0 - 0:54.8: Meet & Greet during Rising Synth & Snare Build
const STAGE9_END = 42.0; // 0:54.8 - 1:00.0: Board Platina 100 -> Accelerate Left -> efill.html at 1:00.0!

const isLowEndMobile = window.innerWidth < 768 || (navigator.hardwareConcurrency || 4) <= 4;

// =========================================================================
// DOM ELEMENTS
// =========================================================================
const stageViewport = document.getElementById('stage-viewport');
const spaceLayer = document.getElementById('space-layer');
const satelliteLayer = document.getElementById('satellite-layer');
const aerialLayer = document.getElementById('aerial-layer');
const streetviewLayer = document.getElementById('streetview-layer');
const satPreviewFrame = document.getElementById('sat-preview-frame');
const aerialPreviewFrame = document.getElementById('aerial-preview-frame');
const streetCleanImg = document.getElementById('street-clean-img');
const parkedBikeCoverPatch = document.getElementById('parked-bike-cover-patch');
const svPreviewFrame = document.getElementById('sv-preview-frame');
const satApiContainer = document.getElementById('sat-api-container');
const aerialApiContainer = document.getElementById('aerial-api-container');
const svApiContainer = document.getElementById('sv-api-container');
const skyGlowOverlay = document.getElementById('sky-glow-overlay');
const transitionFadeOverlay = document.getElementById('transition-fade-overlay');
const entryFlashOverlay = document.getElementById('entry-flash-overlay');
const impactFlashOverlay = document.getElementById('impact-flash-overlay');
const beachRedirectOverlay = document.getElementById('beach-redirect-overlay');
const webglCanvas = document.getElementById('webgl-canvas');

const uiPill = document.getElementById('ui-pill');
const btnReplay = document.getElementById('btn-replay');
const btnStageFull = document.getElementById('btn-stage-full');
const btnStageTv = document.getElementById('btn-stage-tv');
const btnStageSpace = document.getElementById('btn-stage-space');
const btnStageSat = document.getElementById('btn-stage-sat');
const btnStageAerial = document.getElementById('btn-stage-aerial');
const btnStageSv = document.getElementById('btn-stage-sv');
const btnStageHatch = document.getElementById('btn-stage-hatch');
const btnStageMeet = document.getElementById('btn-stage-meet');
const btnStageRide = document.getElementById('btn-stage-ride');
const btnSettings = document.getElementById('btn-settings');
const btnHideUi = document.getElementById('btn-hide-ui');
const btnShowUi = document.getElementById('btn-show-ui');

const apiModal = document.getElementById('api-modal');
const btnCloseModal = document.getElementById('btn-close-modal');
const apiKeyForm = document.getElementById('api-key-form');
const apiKeyInput = document.getElementById('api-key-input');
const btnUsePreview = document.getElementById('btn-use-preview');
const statusToast = document.getElementById('status-toast');
const pickupDialoguePill = document.getElementById('pickup-dialogue-pill');
const pickupDialogueSpeaker = document.getElementById('pickup-dialogue-speaker');
const pickupDialogueText = document.getElementById('pickup-dialogue-text');

let lastDialogueKey = '';
function updatePickupDialogue(speaker, text) {
  if (!pickupDialoguePill || !pickupDialogueText || !pickupDialogueSpeaker) return;
  const key = speaker ? `${speaker}:${text}` : '';
  if (key === lastDialogueKey) return;
  lastDialogueKey = key;
  if (!key) {
    pickupDialoguePill.classList.remove('visible');
    return;
  }
  pickupDialogueSpeaker.textContent = speaker;
  pickupDialogueText.textContent = text;
  pickupDialoguePill.classList.add('visible');
}

// =========================================================================
// RUNTIME STATE & PRE-ALLOCATED VECTORS (ZERO PER-FRAME ALLOCATIONS)
// =========================================================================
let stageMode = 'full'; // 'full' | 'tv' | 'space' | 'satellite' | 'aerial' | 'streetview' | 'hatch' | 'meet' | 'ride'
let seqTime = 0;
let simTime = 0;
let impactTriggered = false;
let flamesCleared = false;
let beachRedirectTriggered = false;
let mapsApiLoaded = false;
let activeApiKey = null;
let toastTimeout = null;

let scene, camera, renderer;
let capsule, varen, girl, spaceImpact, livingRoom, platinaBike;
let girlAction = 'idle';

let halfW = 12;
let halfH = 8;
let craterCapsuleScale = 0.50;
let varenInteriorScale = 0.21;
let varenBaseScale = 1.15;
let girlBaseScale = 1.48;
let unitScale = 0.55;

const SUN_DIR = new THREE.Vector3(-0.72, 0.44, 0.54).normalize();
const xAxis = new THREE.Vector3(1, 0, 0);
const IDENTITY_QUAT = new THREE.Quaternion();

const spaceStartPos = new THREE.Vector3();
const spaceEntryPos = new THREE.Vector3();
const earthBasePos = new THREE.Vector3();
const satStartPos = new THREE.Vector3();
const satTargetPos = new THREE.Vector3();
const aerialStartPos = new THREE.Vector3();
const aerialTargetPos = new THREE.Vector3();
const svStartPos = new THREE.Vector3();
const svImpactPos = new THREE.Vector3();
const craterCapsulePos = new THREE.Vector3();
const varenLandPos = new THREE.Vector3();
const houseRampPos = new THREE.Vector3();
const houseDoorwayPos = new THREE.Vector3();
const doorwayInteriorPos = new THREE.Vector3();
const rampBottomPos = new THREE.Vector3();
const varenWaitPos = new THREE.Vector3();
const girlMeetPos = new THREE.Vector3();
const parkedBikePos = new THREE.Vector3();
let bikeScale = 2.0;

const impactStartPos = new THREE.Vector3();
const impactStartQuat = new THREE.Quaternion();
const impactStartScale = new THREE.Vector3();
const craterEndScale = new THREE.Vector3();

const tempPos = new THREE.Vector3();
const tempDir = new THREE.Vector3();
const clock = new THREE.Clock();

// =========================================================================
// MATH & UI HELPERS
// =========================================================================
function showToast(msg) {
  statusToast.textContent = msg;
  statusToast.classList.remove('opacity-0');
  statusToast.classList.add('opacity-100');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    statusToast.classList.remove('opacity-100');
    statusToast.classList.add('opacity-0');
  }, 2600);
}

function quinticSmoothstep(edge0, edge1, x) {
  const t = Math.max(0.0, Math.min(1.0, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

function easeOutCubic(t) {
  const u = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - u, 3);
}

function lerpYaw(current, target, alpha) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

function knockPulse(t, center, width, ampZ, ampX) {
  const dt = t - center;
  if (dt < 0 || dt > width) return { rz: 0, rx: 0, dy: 0 };
  const env = Math.sin((dt / width) * Math.PI);
  const osc = Math.sin((dt / width) * Math.PI * 3.0);
  return {
    rz: osc * env * ampZ,
    rx: Math.sin((dt / width) * Math.PI * 2.0) * env * ampX,
    dy: Math.abs(osc) * env * 0.025
  };
}

function createEnvironmentTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#cfe5ff');
  grad.addColorStop(0.45, '#f8fafc');
  grad.addColorStop(0.55, '#d6cfc2');
  grad.addColorStop(1.0, '#5a4e42');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#fff5db';
  ctx.fillRect(28, 12, 72, 28);
  ctx.fillRect(156, 18, 68, 24);
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// =========================================================================
// LABEL-FREE SATELLITE & TILTED AERIAL TILE GRIDS (lyrs=s + ESRI FALLBACK)
// =========================================================================
function renderLabelFreeTileGrid(targetEl, centerLatLng, zoom, extraPadTiles = 1) {
  if (!targetEl) return;
  const tileSize = 256;
  const n = Math.pow(2, zoom);
  const latRad = (centerLatLng.lat * Math.PI) / 180;
  const xFloat = ((centerLatLng.lng + 180) / 360) * n;
  const yFloat = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;

  const centerTileX = Math.floor(xFloat);
  const centerTileY = Math.floor(yFloat);
  const fracX = (xFloat - centerTileX) * tileSize;
  const fracY = (yFloat - centerTileY) * tileSize;

  const viewW = window.innerWidth;
  const viewH = window.innerHeight;
  const colsHalf = Math.ceil(viewW / (2 * tileSize)) + extraPadTiles;
  const rowsHalf = Math.ceil(viewH / (2 * tileSize)) + extraPadTiles;
  const centerScreenX = viewW * 0.5;
  const centerScreenY = viewH * 0.5;

  const frag = document.createDocumentFragment();
  for (let dy = -rowsHalf; dy <= rowsHalf; dy++) {
    for (let dx = -colsHalf; dx <= colsHalf; dx++) {
      const tx = centerTileX + dx;
      const ty = centerTileY + dy;
      const left = Math.round(centerScreenX + dx * tileSize - fracX);
      const top = Math.round(centerScreenY + dy * tileSize - fracY);

      const img = document.createElement('img');
      const sub = Math.abs(tx + ty) % 4;
      img.src = `https://mt${sub}.google.com/vt/lyrs=s&x=${tx}&y=${ty}&z=${zoom}`;
      img.alt = '';
      img.draggable = false;
      img.decoding = 'async';
      img.style.cssText = `position:absolute;left:${left}px;top:${top}px;width:${tileSize + 1}px;height:${tileSize + 1}px;display:block;pointer-events:none;user-select:none;`;
      img.onerror = function () {
        if (!this.dataset.fallback) {
          this.dataset.fallback = '1';
          this.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`;
        }
      };
      frag.appendChild(img);
    }
  }

  targetEl.innerHTML = '';
  targetEl.appendChild(frag);
}

function renderLabelFreeSatelliteTiles() {
  renderLabelFreeTileGrid(satPreviewFrame, SAT_TARGET, 19, 1);
  renderLabelFreeTileGrid(aerialPreviewFrame, AERIAL_TARGET, 19, 2);
}

// =========================================================================
// RESPONSIVE TRAJECTORIES & HOUSE DOORWAY ANCHORING (PORTRAIT & LANDSCAPE)
// =========================================================================
function updateResponsiveTrajectories() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const aspect = width / Math.max(height, 1);

  renderLabelFreeSatelliteTiles();

  if (camera && renderer) {
    const pr = Math.min(window.devicePixelRatio || 1, isLowEndMobile ? 1.25 : 1.5);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(pr);

    const dist = camera.position.z;
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    halfH = Math.tan(vFov / 2) * dist;
    halfW = halfH * aspect;

    if (spaceImpact) spaceImpact.setPixelRatio(pr);
    if (livingRoom) livingRoom.resize(aspect);
  }

  // Stage 1: Deep Space -> Earth
  const earthOffsetX = Math.min(halfW * 0.42, 7.6);
  const earthOffsetY = -Math.min(halfH * 0.34, 3.8);
  earthBasePos.set(earthOffsetX, earthOffsetY, -4.5);
  if (spaceImpact) {
    spaceImpact.earthGroup.position.copy(earthBasePos);
    const earthScale = Math.max(0.75, Math.min(1.15, Math.min(halfW, halfH) / 8.5));
    spaceImpact.earthGroup.scale.setScalar(earthScale);
  }
  spaceStartPos.set(-halfW * 1.05, halfH * 0.92, 1.5);
  spaceEntryPos.set(earthOffsetX - 3.6, earthOffsetY + 2.6, -0.5);

  // Stage 2: Top-Down Satellite -> Left-hand roadside landing patch
  satStartPos.set(halfW * 0.95, halfH * 1.02, 2.5);
  satTargetPos.set(-halfW * 0.16, -halfH * 0.04, 0.0);

  // Stage 3: Tilted Oblique Aerial Dive -> Streaks diagonally across Highway 44 toward left-hand roadside
  aerialStartPos.set(halfW * 0.88, halfH * 0.96, 1.8);
  aerialTargetPos.set(-halfW * 0.24, -halfH * 0.14, -0.8);

  // Stage 4 & 6: Street View facing left -> Steep descent to open roadside patch
  svStartPos.set(halfW * 0.78, halfH * 1.15, -3.0);
  const impactX = aspect < 0.85 ? -halfW * 0.14 : -Math.min(halfW * 0.16, halfH * 0.30);
  svImpactPos.set(impactX, -halfH * 0.44, 0.0);

  const craterScale = Math.max(0.72, Math.min(1.15, halfW / 12.2));
  if (spaceImpact) {
    spaceImpact.impactGroup.position.copy(svImpactPos);
    spaceImpact.impactGroup.scale.setScalar(craterScale);
  }

  // Capsule rests grounded inside crater; tucked interior scale prevents leg protrusion while hatching
  craterCapsuleScale = 0.50 * craterScale;
  varenInteriorScale = craterCapsuleScale * 0.42;
  unitScale = craterCapsuleScale / 0.90;
  const charScaleFactor = aspect < 0.85 ? THREE.MathUtils.clamp(aspect / 0.70, 0.74, 1.0) : 1.0;
  varenBaseScale = halfH * 0.128 * charScaleFactor;
  girlBaseScale = varenBaseScale * 1.28;

  // Capsule rests embedded slightly inside the molten crater bowl
  craterCapsulePos.set(
    svImpactPos.x,
    svImpactPos.y + capsule.RADIUS * craterCapsuleScale * 0.54,
    svImpactPos.z + 0.12
  );
  capsule.contactShadow.position.set(
    craterCapsulePos.x,
    svImpactPos.y - 0.08 * unitScale,
    craterCapsulePos.z - 0.15
  );
  capsule.contactShadow.scale.setScalar(craterCapsuleScale * 1.05);

  // Clear capsule's front rim by >= 2.2 units so VAREN lands cleanly in front with zero shell intersection
  varenLandPos.set(
    craterCapsulePos.x + 0.55 * unitScale,
    svImpactPos.y - 0.16 * unitScale,
    craterCapsulePos.z + capsule.RADIUS * craterCapsuleScale + 2.45
  );

  // Exact dark open doorway with beige chair (upper-left of concrete ramp, left of black motorbike)
  // Roughly x ≈ -0.26 * halfW, y ≈ 0.04 * halfH in landscape, responsive on portrait phones
  const doorwayX = aspect < 0.85
    ? -halfW * 0.60
    : -Math.min(halfW * 0.60, halfH * 0.462);
  const rampDx = aspect < 0.85 ? halfW * 0.14 : Math.min(halfW * 0.06, halfH * 0.105);
  const pairSpacingX = aspect < 0.85 ? Math.max(1.35, halfW * 0.36) : Math.min(2.35, halfW * 0.15);

  houseDoorwayPos.set(
    doorwayX,
    halfH * 0.04,
    -2.2
  );

  doorwayInteriorPos.set(
    doorwayX - rampDx * 0.45,
    halfH * 0.045,
    -2.95
  );

  rampBottomPos.set(
    doorwayX + rampDx,
    -halfH * 0.17,
    -0.85
  );
  girlMeetPos.copy(rampBottomPos);

  varenWaitPos.set(
    rampBottomPos.x + pairSpacingX,
    -halfH * 0.19,
    -0.75
  );

  houseRampPos.set(
    THREE.MathUtils.lerp(varenLandPos.x, varenWaitPos.x, 0.54),
    THREE.MathUtils.lerp(varenLandPos.y, varenWaitPos.y, 0.58),
    THREE.MathUtils.lerp(varenLandPos.z, varenWaitPos.z, 0.55)
  );

  // Stage 9: Exact screen alignment over the real parked Street View bike (~38.5% X, ~61% Y, bottom at 68% Y)
  const zScale = (22.0 - (-0.32)) / 22.0;
  // Bigger, full-sized Platina 100 bike (~1.52x larger) matching Street View scale
  parkedBikePos.set(-0.23 * halfW * zScale, -0.37 * halfH * zScale, -0.32);
  bikeScale = (aspect < 0.85 ? 0.38 : 0.52) * halfH * zScale;

  if (platinaBike && seqTime < STAGE8_END + 1.2) {
    platinaBike.bikeGroup.position.copy(parkedBikePos);
    platinaBike.bikeGroup.scale.setScalar(bikeScale);
  }

  // Keep embedded capsule synchronized if user resizes mid-sequence
  if (seqTime >= STAGE3_END + STAGE4_IMPACT_OFFSET && seqTime < STAGE7_END && impactTriggered) {
    capsule.group.scale.setScalar(craterCapsuleScale);
  }
}

let cleanStreetReady = false;

/**
 * Preloads clean street backdrop (./street_clean.jpg or .png) silently so it swaps seamlessly at takeoff.
 */
function loadCleanStreetBackdrop() {
  if (!streetCleanImg) return;
  const candidates = ['./street_clean.jpg', './street_clean.png'];
  let idx = 0;
  function tryNext() {
    if (idx >= candidates.length) return;
    const src = candidates[idx++];
    streetCleanImg.onload = () => {
      cleanStreetReady = true;
      streetCleanImg.style.opacity = '0';
      streetCleanImg.classList.remove('hidden');
    };
    streetCleanImg.onerror = tryNext;
    streetCleanImg.src = src;
  }
  tryNext();
}

function setParkedBikeHiddenOnMap(hide) {
  if (!hide) {
    if (streetCleanImg) streetCleanImg.style.opacity = '0';
    if (parkedBikeCoverPatch) parkedBikeCoverPatch.style.opacity = '0';
    return;
  }
  if (cleanStreetReady && streetCleanImg) {
    streetCleanImg.style.opacity = '1';
  } else if (parkedBikeCoverPatch) {
    parkedBikeCoverPatch.style.opacity = '1';
  }
}

/**
 * Loads ./platina100.png (or .jpg), keys any opaque black backdrop smoothly to alpha=0,
 * builds bikeGroup with tire contact shadow, headlamp beam & rear roadside dust/exhaust trail.
 */
function createPlatinaBikeRig(parentScene, isMobile) {
  const bikeGroup = new THREE.Group();
  bikeGroup.visible = false;
  parentScene.add(bikeGroup);

  function makeRadialTex(innerCol, midCol) {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0.0, innerCol);
    g.addColorStop(0.42, midCol);
    g.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Fallback placeholder canvas texture until platina100 finishes decoding
  const bikeMat = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const bikePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.0), bikeMat);
  bikePlane.position.set(0, 0.50, 0.0);
  bikeGroup.add(bikePlane);

  // Key out opaque black backgrounds (r<18,g<18,b<18 feathered 18..36) without perforating already-transparent PNG parts
  function processBikeImage(img) {
    const w = img.naturalWidth || img.width || 1026;
    const h = img.naturalHeight || img.height || 634;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const tlA = d[3];
    const isAlreadyCutout = tlA < 128;

    if (!isAlreadyCutout) {
      // Flood-key near-black exterior background cleanly (feathered 18..36) leaving black tires/tank solid
      const visited = new Uint8Array(w * h);
      const stack = [0, w - 1, (h - 1) * w, h * w - 1];
      while (stack.length > 0) {
        const pIdx = stack.pop();
        if (visited[pIdx]) continue;
        visited[pIdx] = 1;
        const off = pIdx * 4;
        const lumMax = Math.max(d[off], d[off + 1], d[off + 2]);
        if (lumMax < 36) {
          if (lumMax < 18) {
            d[off + 3] = 0;
          } else {
            const feather = (lumMax - 18) / 18;
            d[off + 3] = Math.round(d[off + 3] * feather);
          }
          const x = pIdx % w;
          const y = (pIdx / w) | 0;
          if (x > 0 && !visited[pIdx - 1]) stack.push(pIdx - 1);
          if (x + 1 < w && !visited[pIdx + 1]) stack.push(pIdx + 1);
          if (y > 0 && !visited[pIdx - w]) stack.push(pIdx - w);
          if (y + 1 < h && !visited[pIdx + w]) stack.push(pIdx + w);
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }

    const aspect = w / Math.max(1, h);
    bikePlane.geometry.dispose();
    bikePlane.geometry = new THREE.PlaneGeometry(aspect, 1.0);
    // Flip horizontally to match the real Street View parked motorcycle orientation & scale
    bikePlane.scale.x = -1;

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    bikeMat.map = tex;
    bikeMat.needsUpdate = true;
  }

  const bikeCandidates = ['./platina100.png', './platina100.jpg'];
  let bIdx = 0;
  function loadNextBikeImg() {
    if (bIdx >= bikeCandidates.length) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => processBikeImage(img);
    img.onerror = loadNextBikeImg;
    img.src = bikeCandidates[bIdx++];
  }
  loadNextBikeImg();

  // Tire contact-shadow oval moving tightly with bikeGroup
  const shadowMat = new THREE.MeshBasicMaterial({
    map: makeRadialTex('rgba(5, 5, 7, 0.72)', 'rgba(5, 5, 7, 0.28)'),
    transparent: true,
    opacity: 0.78,
    depthWrite: false
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.44), shadowMat);
  contactShadow.rotation.x = -Math.PI * 0.42;
  contactShadow.position.set(0.0, 0.02, -0.02);
  bikeGroup.add(contactShadow);

  // Soft warm additive headlamp beam pointing left (-X)
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 128; beamCanvas.height = 64;
  const bCtx = beamCanvas.getContext('2d');
  const bGrad = bCtx.createLinearGradient(128, 32, 0, 32);
  bGrad.addColorStop(0.0, 'rgba(255, 236, 175, 0.88)');
  bGrad.addColorStop(0.35, 'rgba(255, 214, 130, 0.34)');
  bGrad.addColorStop(1.0, 'rgba(255, 190, 90, 0.0)');
  bCtx.fillStyle = bGrad;
  bCtx.beginPath();
  bCtx.moveTo(128, 28);
  bCtx.lineTo(0, 2);
  bCtx.lineTo(0, 62);
  bCtx.lineTo(128, 36);
  bCtx.closePath();
  bCtx.fill();
  const beamTex = new THREE.CanvasTexture(beamCanvas);
  beamTex.colorSpace = THREE.SRGBColorSpace;

  const headlightMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const headlightMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.62), headlightMat);
  headlightMesh.position.set(-1.12, 0.58, 0.08);
  headlightMesh.visible = false;
  bikeGroup.add(headlightMesh);

  // Lightweight rear exhaust / roadside dust particles behind rear tire
  const count = isMobile ? 24 : 36;
  const positions = new Float32Array(count * 3);
  const vels = new Float32Array(count * 3);
  const lives = new Float32Array(count);
  const maxLives = new Float32Array(count);
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  geo.setAttribute('position', posAttr);
  const dustMat = new THREE.PointsMaterial({
    size: 0.28,
    map: makeRadialTex('rgba(226, 222, 212, 0.68)', 'rgba(180, 175, 165, 0.24)'),
    transparent: true,
    opacity: 0.55,
    depthWrite: false
  });
  const exhaustPoints = new THREE.Points(geo, dustMat);
  exhaustPoints.frustumCulled = false;
  exhaustPoints.visible = false;
  parentScene.add(exhaustPoints);

  function reset() {
    bikePlane.visible = false;
    contactShadow.visible = false;
    headlightMesh.visible = false;
    headlightMat.opacity = 0.0;
    exhaustPoints.visible = false;
    bikeGroup.rotation.set(0, 0, 0);
    for (let i = 0; i < count; i++) {
      lives[i] = 1.0;
      maxLives[i] = 0.5;
      positions[i * 3 + 1] = -999;
    }
    posAttr.needsUpdate = true;
  }

  function updateExhaust(dt, emitting, rearWorldPos, scaleMul) {
    if (!emitting && !exhaustPoints.visible) return;
    let anyActive = emitting;
    for (let i = 0; i < count; i++) {
      lives[i] += dt;
      if (lives[i] >= maxLives[i]) {
        if (emitting) {
          lives[i] = Math.random() * 0.08;
          maxLives[i] = 0.35 + Math.random() * 0.35;
          positions[i * 3]     = rearWorldPos.x + (Math.random() - 0.5) * 0.12 * scaleMul;
          positions[i * 3 + 1] = rearWorldPos.y + (Math.random() * 0.10) * scaleMul;
          positions[i * 3 + 2] = rearWorldPos.z + (Math.random() - 0.5) * 0.10 * scaleMul;
          vels[i * 3]     = (0.85 + Math.random() * 1.1) * scaleMul;
          vels[i * 3 + 1] = (0.28 + Math.random() * 0.45) * scaleMul;
          vels[i * 3 + 2] = (Math.random() - 0.5) * 0.25 * scaleMul;
          anyActive = true;
        } else {
          positions[i * 3 + 1] = -999;
        }
      } else {
        anyActive = true;
        positions[i * 3]     += vels[i * 3] * dt;
        positions[i * 3 + 1] += vels[i * 3 + 1] * dt;
        positions[i * 3 + 2] += vels[i * 3 + 2] * dt;
      }
    }
    exhaustPoints.visible = anyActive;
    posAttr.needsUpdate = true;
  }

  reset();
  return { bikeGroup, bikePlane, contactShadow, headlightMesh, headlightMat, exhaustPoints, updateExhaust, reset };
}

// =========================================================================
// THREE.JS R160 INITIALIZATION (SINGLE UNIFIED RENDERER & SCENE)
// =========================================================================
function initThree() {
  scene = new THREE.Scene();
  scene.environment = createEnvironmentTexture();

  const width = window.innerWidth;
  const height = window.innerHeight;
  camera = new THREE.PerspectiveCamera(45, width / Math.max(height, 1), 0.1, 300);
  camera.position.set(0, 0, 22);

  renderer = new THREE.WebGLRenderer({
    canvas: webglCanvas,
    alpha: true,
    antialias: !isLowEndMobile,
    powerPreference: 'high-performance'
  });
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  // Lightweight scene lighting (no shadow maps)
  scene.add(new THREE.AmbientLight(0xffffff, 0.92));

  const keyLight = new THREE.DirectionalLight(0xfff6e5, 1.38);
  keyLight.position.set(4.5, 9.5, 8.5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xffbe4a, 0.95);
  rimLight.position.set(-4.0, 5.5, -5.5);
  scene.add(rimLight);

  spaceImpact = createSpaceAndImpact({ scene, sunDir: SUN_DIR, isLowEndMobile });
  capsule = createMechanicalCapsule({ isLowEndMobile });
  varen = createVarenCharacter({ scene, isLowEndMobile });
  girl = createGirlRig(scene, isLowEndMobile);
  platinaBike = createPlatinaBikeRig(scene, isLowEndMobile);
  livingRoom = createLivingRoomScene(renderer, isLowEndMobile);
  loadCleanStreetBackdrop();

  scene.add(capsule.contactShadow);
  spaceImpact.capsuleMount.add(capsule.group);

  updateResponsiveTrajectories();
}

// =========================================================================
// OPTIONAL GOOGLE MAPS JS API INTEGRATION (100% LABEL-FREE)
// =========================================================================
function initNativeGoogleMaps() {
  try {
    satPreviewFrame.classList.add('hidden');
    if (aerialPreviewFrame) aerialPreviewFrame.classList.add('hidden');
    svPreviewFrame.classList.add('hidden');
    satApiContainer.classList.remove('hidden');
    if (aerialApiContainer) aerialApiContainer.classList.remove('hidden');
    svApiContainer.classList.remove('hidden');

    const mapStyles = [
      { elementType: 'labels', stylers: [{ visibility: 'off' }] },
      { featureType: 'poi', stylers: [{ visibility: 'off' }] },
      { featureType: 'transit', stylers: [{ visibility: 'off' }] },
      { featureType: 'road', elementType: 'labels', stylers: [{ visibility: 'off' }] }
    ];

    new google.maps.Map(satApiContainer, {
      center: SAT_TARGET,
      zoom: 19,
      mapTypeId: 'satellite',
      disableDefaultUI: true,
      clickableIcons: false,
      gestureHandling: 'none',
      styles: mapStyles
    });

    if (aerialApiContainer) {
      new google.maps.Map(aerialApiContainer, {
        center: AERIAL_TARGET,
        zoom: 19,
        heading: AERIAL_HEADING,
        tilt: AERIAL_TILT,
        mapTypeId: 'satellite',
        disableDefaultUI: true,
        clickableIcons: false,
        gestureHandling: 'none',
        styles: mapStyles
      });
    }

    new google.maps.StreetViewPanorama(svApiContainer, {
      position: ROAD_SPOT,
      pov: { heading: SV_HEADING, pitch: SV_PITCH },
      zoom: 1,
      disableDefaultUI: true,
      panControl: false,
      zoomControl: false,
      linksControl: false,
      clickToGo: false,
      scrollwheel: false,
      enableCloseButton: false,
      disableDoubleClickZoom: true,
      motionTracking: false
    });

    showToast('Google Maps JS API enabled');
  } catch (err) {
    console.error('Google Maps API init error:', err);
    usePreviewMode();
    showToast('Reverted to Free Preview Mode');
  }
}

function loadGoogleMapsApi(apiKey) {
  if (mapsApiLoaded && activeApiKey === apiKey && window.google && window.google.maps) {
    initNativeGoogleMaps();
    return;
  }

  window.gm_authFailure = () => {
    showToast('Invalid Google Maps API key — using Preview Mode');
    usePreviewMode();
  };

  window.__onMeteorMapsReady = () => {
    mapsApiLoaded = true;
    activeApiKey = apiKey;
    initNativeGoogleMaps();
  };

  const oldScript = document.getElementById('meteor-gmaps-sdk');
  if (oldScript) oldScript.remove();

  const script = document.createElement('script');
  script.id = 'meteor-gmaps-sdk';
  script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&callback=__onMeteorMapsReady`;
  script.async = true;
  script.defer = true;
  script.onerror = () => {
    showToast('Could not load Maps JS API — using Preview Mode');
    usePreviewMode();
  };
  document.head.appendChild(script);
}

function usePreviewMode() {
  satApiContainer.classList.add('hidden');
  if (aerialApiContainer) aerialApiContainer.classList.add('hidden');
  svApiContainer.classList.add('hidden');
  satPreviewFrame.classList.remove('hidden');
  if (aerialPreviewFrame) aerialPreviewFrame.classList.remove('hidden');
  svPreviewFrame.classList.remove('hidden');
  renderLabelFreeSatelliteTiles();
}

// =========================================================================
// SEQUENCE CONTROLLER & STAGE TRANSITIONS
// =========================================================================
function updateStageButtons() {
  const buttons = [
    [btnStageFull, 'full'],
    [btnStageTv, 'tv'],
    [btnStageSpace, 'space'],
    [btnStageSat, 'satellite'],
    [btnStageAerial, 'aerial'],
    [btnStageSv, 'streetview'],
    [btnStageHatch, 'hatch'],
    [btnStageMeet, 'meet'],
    [btnStageRide, 'ride']
  ];
  for (const [btn, mode] of buttons) {
    if (!btn) continue;
    btn.className = stageMode === mode
      ? 'rounded-full px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition bg-white text-neutral-950'
      : 'rounded-full px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition text-neutral-300 hover:text-white hover:bg-white/10';
  }
}

function setLayerVisibility(activeStage) {
  const showSpace = activeStage === 'space';
  const showSat = activeStage === 'satellite';
  const showAerial = activeStage === 'aerial';
  const showSv = activeStage === 'streetview';

  spaceLayer.classList.toggle('opacity-100', showSpace);
  spaceLayer.classList.toggle('opacity-0', !showSpace);

  satelliteLayer.classList.toggle('opacity-100', showSat);
  satelliteLayer.classList.toggle('opacity-0', !showSat);
  satelliteLayer.classList.toggle('pointer-events-none', !showSat);

  if (aerialLayer) {
    aerialLayer.classList.toggle('opacity-100', showAerial);
    aerialLayer.classList.toggle('opacity-0', !showAerial);
    aerialLayer.classList.toggle('pointer-events-none', !showAerial);
  }

  streetviewLayer.classList.toggle('opacity-100', showSv);
  streetviewLayer.classList.toggle('opacity-0', !showSv);
  streetviewLayer.classList.add('pointer-events-none');

  if (platinaBike) {
    platinaBike.bikeGroup.visible = showSv;
  }

  if (!showSv) {
    webglCanvas.style.pointerEvents = 'auto';
  }
}

function attachCapsuleForFlight() {
  if (capsule.group.parent !== spaceImpact.capsuleMount) {
    spaceImpact.capsuleMount.add(capsule.group);
  }
  capsule.group.visible = true;
  capsule.group.position.set(0, 0, 0);
  capsule.group.rotation.set(0, 0, 0);
  capsule.group.scale.setScalar(1.0);
  capsule.applyOpeningPose(0.0);
  capsule.setCloakGlitch(0.0, 1.0, 0, 0);
  capsule.contactShadow.visible = false;
  capsule.setReentryHeat(1.0);
}

function settleCapsuleInCraterImmediate() {
  if (capsule.group.parent !== scene) {
    scene.add(capsule.group);
  }
  capsule.group.visible = true;
  capsule.group.position.copy(craterCapsulePos);
  capsule.group.quaternion.copy(IDENTITY_QUAT);
  capsule.group.scale.setScalar(craterCapsuleScale);
  capsule.applyOpeningPose(0.0);
  capsule.setCloakGlitch(0.0, 1.0, 0, 0);
  capsule.contactShadow.visible = true;
  capsule.setReentryHeat(0.0);
}

function restartSequence(mode = stageMode) {
  stageMode = mode;
  impactTriggered = false;
  flamesCleared = false;
  beachRedirectTriggered = false;
  updateStageButtons();

  skyGlowOverlay.style.opacity = '0';
  if (transitionFadeOverlay) transitionFadeOverlay.style.opacity = '0';
  if (beachRedirectOverlay) beachRedirectOverlay.style.opacity = '0';
  entryFlashOverlay.style.opacity = '0';
  impactFlashOverlay.style.opacity = '0';
  stageViewport.style.transform = 'translate3d(0, 0, 0) scale(1)';
  if (aerialPreviewFrame) {
    aerialPreviewFrame.style.transform = 'perspective(900px) rotateX(54deg) rotateZ(-58deg) scale(1.85)';
  }

  if (varen.root.parent !== scene) {
    scene.add(varen.root);
  }
  varen.root.visible = false;
  varen.setLegsVisible(false);
  varen.setOpacity(1.0);
  varen.contactShadow.visible = false;
  varen.state.action = 'crouch';
  varen.state.emotion = 'surprised';
  varen.state.wingUnfurl = 0.0;
  varen.state.crouchDepth = 1.0;

  if (girl) {
    if (girl.root.parent !== scene) {
      scene.add(girl.root);
    }
    girl.root.visible = false;
    girl.contactShadow.visible = false;
    girl.setOpacity(0.0);
    girl.root.position.copy(doorwayInteriorPos);
    girl.root.scale.setScalar(girlBaseScale * 0.68);
    girlAction = 'idle';
  }
  if (platinaBike) {
    platinaBike.reset();
    platinaBike.bikeGroup.position.copy(parkedBikePos);
    platinaBike.bikeGroup.scale.setScalar(bikeScale);
  }
  setParkedBikeHiddenOnMap(false);

  spaceImpact.impactGroup.visible = false;
  spaceImpact.setAftermathOpacity(1.0);
  spaceImpact.meteorGroup.visible = true;
  spaceImpact.setFlameOpacity(1.0);
  attachCapsuleForFlight();
  webglCanvas.style.pointerEvents = 'auto';

  if (livingRoom) {
    livingRoom.setProgress(0.25);
  }

  if (mode === 'full' || mode === 'tv') {
    seqTime = 0;
    setLayerVisibility('tv');
  } else if (mode === 'space') {
    seqTime = STAGE0_END;
    setLayerVisibility('space');
  } else if (mode === 'satellite') {
    seqTime = STAGE1_END;
    setLayerVisibility('satellite');
  } else if (mode === 'aerial') {
    seqTime = STAGE2_END;
    setLayerVisibility('aerial');
  } else if (mode === 'streetview') {
    seqTime = STAGE3_END;
    setLayerVisibility('streetview');
  } else if (mode === 'hatch') {
    seqTime = STAGE5_END;
    impactTriggered = true;
    flamesCleared = true;
    setLayerVisibility('streetview');
    spaceImpact.spaceGroup.visible = false;
    spaceImpact.meteorGroup.visible = false;
    spaceImpact.impactGroup.visible = true;
    spaceImpact.setAftermathOpacity(1.0);
    settleCapsuleInCraterImmediate();
  } else if (mode === 'meet') {
    seqTime = STAGE7_END;
    impactTriggered = true;
    flamesCleared = true;
    setLayerVisibility('streetview');
    spaceImpact.spaceGroup.visible = false;
    spaceImpact.meteorGroup.visible = false;
    spaceImpact.impactGroup.visible = false;
    spaceImpact.setAftermathOpacity(0.0);
    capsule.group.visible = false;
    capsule.contactShadow.visible = false;
    capsule.setCloakGlitch(0.0, 0.0, simTime, 0);
    varen.root.visible = true;
    varen.setLegsVisible(true);
    varen.contactShadow.visible = true;
    varen.root.position.copy(varenLandPos);
    varen.root.scale.setScalar(varenBaseScale);
    varen.root.rotation.y = 0;
    varen.setOpacity(1.0);
    varen.state.action = 'idle';
    varen.state.emotion = 'happy';
    varen.state.wingUnfurl = 1.0;
  } else if (mode === 'ride') {
    seqTime = STAGE8_END;
    impactTriggered = true;
    flamesCleared = true;
    setLayerVisibility('streetview');
    spaceImpact.spaceGroup.visible = false;
    spaceImpact.meteorGroup.visible = false;
    spaceImpact.impactGroup.visible = false;
    spaceImpact.setAftermathOpacity(0.0);
    capsule.group.visible = false;
    capsule.contactShadow.visible = false;
    capsule.setCloakGlitch(0.0, 0.0, simTime, 0);
    varen.root.visible = true;
    varen.setLegsVisible(true);
    varen.contactShadow.visible = true;
    varen.root.position.copy(varenWaitPos);
    varen.root.scale.setScalar(varenBaseScale * 0.86);
    varen.root.rotation.y = 0;
    varen.setOpacity(1.0);
    varen.state.action = 'idle';
    varen.state.emotion = 'happy';
    varen.state.wingUnfurl = 1.0;
    girl.root.visible = true;
    girl.contactShadow.visible = true;
    girl.root.position.copy(girlMeetPos);
    girl.root.scale.setScalar(girlBaseScale * 0.88);
    girl.root.rotation.y = 0;
    girl.setOpacity(1.0);
    girlAction = 'idle';
  }
}

// =========================================================================
// MAIN 60FPS ANIMATION LOOP (STAGES 0 -> 8)
// =========================================================================
let readyNotified = false;
function animate() {
  requestAnimationFrame(animate);

  if (landscapeBlocked) {
    clock.getDelta();
    if (renderer && scene && camera) renderer.render(scene, camera);
    return;
  }

  const dt = Math.min(clock.getDelta(), 0.05);
  simTime += dt;
  seqTime += dt;

  // Gently pace full autoplay against audio/for.mp3 (0:18.0 .. 1:00.0) so impact hits 0:36.5 and exit hits 1:00.0
  if (stageMode === 'full') {
    const bgmT = getMusicTime(18.0 + seqTime);
    if (bgmT >= 18.0 && bgmT < 62.0) {
      const targetSeq = Math.max(0, bgmT - 18.0);
      if (Math.abs(targetSeq - seqTime) > 0.35) {
        seqTime += (targetSeq - seqTime) * Math.min(1, dt * 3.0);
      }
    }
  }

  // Loop single-stage previews cleanly if locked on TV, Space, Satellite, or Aerial
  if (stageMode === 'tv' && seqTime >= STAGE0_END - 0.9) {
    seqTime = 0;
  } else if (stageMode === 'space' && seqTime >= STAGE1_END) {
    seqTime = STAGE0_END;
  } else if (stageMode === 'satellite' && seqTime >= STAGE2_END) {
    seqTime = STAGE1_END;
  } else if (stageMode === 'aerial' && seqTime >= STAGE3_END) {
    seqTime = STAGE2_END;
  }

  let shakeAmp = 0;
  let zoomBoost = 1.0;

  // Update flight capsule slow tumble & shaders only during flight stages (Stages 1-4 pre-impact)
  if (seqTime >= STAGE0_END && seqTime < STAGE3_END + STAGE4_IMPACT_OFFSET) {
    capsule.group.rotation.x += dt * 0.45;
    capsule.group.rotation.y += dt * 0.65;
  }

  if (seqTime < STAGE7_END) {
    updatePickupDialogue(null, '');
  }

  // -----------------------------------------------------------------------
  // STAGE 0: COZY 3D LIVING ROOM TV INTRO (0.0s .. 5.2s)
  // -----------------------------------------------------------------------
  if (seqTime < STAGE0_END) {
    setLayerVisibility('tv');
    entryFlashOverlay.style.opacity = '0';
    impactFlashOverlay.style.opacity = '0';
    skyGlowOverlay.style.opacity = '0';

    const zoomT = seqTime > STAGE0_END - 0.85
      ? quinticSmoothstep(STAGE0_END - 0.85, STAGE0_END, seqTime)
      : 0.0;
    const crossFade = seqTime > STAGE0_END - 0.40
      ? quinticSmoothstep(STAGE0_END - 0.40, STAGE0_END, seqTime)
      : 0.0;
    if (transitionFadeOverlay) transitionFadeOverlay.style.opacity = String(crossFade);
    stageViewport.style.transform = 'translate3d(0, 0, 0) scale(1)';

    if (livingRoom) {
      livingRoom.update(dt, simTime, false, 0, {
        zoomT,
        windowFlash: 0,
        tvGlitch: 0,
        startled: false
      });
      livingRoom.render(renderer);
    }
    return;
  }

  // -----------------------------------------------------------------------
  // STAGE 1: DEEP SPACE -> EARTH ATMOSPHERIC ENTRY (5.2s .. 9.6s)
  // -----------------------------------------------------------------------
  if (seqTime < STAGE1_END) {
    setLayerVisibility('space');
    const s1Age = seqTime - STAGE0_END;
    const t = Math.min(1, s1Age / (STAGE1_END - STAGE0_END));
    const eased = Math.pow(t, 1.35);

    if (transitionFadeOverlay) {
      transitionFadeOverlay.style.opacity = String(Math.max(0, 1.0 - s1Age / 0.42));
    }

    spaceImpact.spaceGroup.visible = true;
    spaceImpact.impactGroup.visible = false;
    spaceImpact.meteorGroup.visible = true;

    tempPos.lerpVectors(spaceStartPos, spaceEntryPos, eased);
    tempDir.subVectors(spaceEntryPos, spaceStartPos).normalize();
    spaceImpact.meteorGroup.position.copy(tempPos);
    spaceImpact.meteorGroup.quaternion.setFromUnitVectors(xAxis, tempDir);

    const mScale = 0.62 * (1.0 - eased * 0.45);
    spaceImpact.meteorGroup.scale.setScalar(mScale);

    const fadeIn = Math.min(1, t / 0.08);
    spaceImpact.setFlameOpacity(fadeIn);
    capsule.setReentryHeat(0.65 + eased * 0.35);

    const mPower = 0.8 + eased * 2.2;
    spaceImpact.updateClocks(simTime, dt, tempPos, mPower);

    const entryFlash = t > 0.80 ? Math.sin(((t - 0.80) / 0.20) * Math.PI * 0.5) : 0;
    entryFlashOverlay.style.opacity = String(entryFlash * 0.92);
    skyGlowOverlay.style.opacity = '0';
    impactFlashOverlay.style.opacity = '0';

    shakeAmp = t > 0.65 ? (t - 0.65) * 9.0 : 0;
    zoomBoost = 1.0 + Math.pow(t, 3.0) * 0.08;
  }
  // -----------------------------------------------------------------------
  // STAGE 2: LABEL-FREE SATELLITE TARGET APPROACH (9.6s .. 12.6s)
  // -----------------------------------------------------------------------
  else if (seqTime < STAGE2_END) {
    setLayerVisibility('satellite');
    if (transitionFadeOverlay) transitionFadeOverlay.style.opacity = '0';

    const t = (seqTime - STAGE1_END) / (STAGE2_END - STAGE1_END);
    const eased = Math.pow(t, 1.25);

    spaceImpact.spaceGroup.visible = false;
    spaceImpact.impactGroup.visible = false;
    spaceImpact.meteorGroup.visible = true;

    const postFlash = Math.max(0, 1.0 - t / 0.22);
    entryFlashOverlay.style.opacity = String(postFlash * 0.88);
    skyGlowOverlay.style.opacity = '0';
    impactFlashOverlay.style.opacity = '0';

    tempPos.lerpVectors(satStartPos, satTargetPos, eased);
    tempDir.subVectors(satTargetPos, satStartPos).normalize();
    spaceImpact.meteorGroup.position.copy(tempPos);
    spaceImpact.meteorGroup.quaternion.setFromUnitVectors(xAxis, tempDir);

    const mScale = 0.72 * (1.0 - eased * 0.36);
    spaceImpact.meteorGroup.scale.setScalar(mScale);
    spaceImpact.setFlameOpacity(1.0);
    capsule.setReentryHeat(0.82);
    spaceImpact.updateClocks(simTime, dt, null, 0);

    zoomBoost = 1.0 + eased * 0.14;
    shakeAmp = eased * 5.0;
  }
  // -----------------------------------------------------------------------
  // STAGE 3: TILTED OBLIQUE AERIAL VIEW DIVE (12.6s .. 15.4s, 2.8s)
  // -----------------------------------------------------------------------
  else if (seqTime < STAGE3_END) {
    setLayerVisibility('aerial');
    if (transitionFadeOverlay) transitionFadeOverlay.style.opacity = '0';
    entryFlashOverlay.style.opacity = '0';
    impactFlashOverlay.style.opacity = '0';

    const t = Math.min(1, (seqTime - STAGE2_END) / (STAGE3_END - STAGE2_END));
    const eased = Math.pow(t, 1.30);

    if (aerialPreviewFrame) {
      const aerialScale = THREE.MathUtils.lerp(1.85, 2.18, eased);
      aerialPreviewFrame.style.transform = `perspective(900px) rotateX(54deg) rotateZ(-58deg) scale(${aerialScale.toFixed(4)})`;
    }

    spaceImpact.spaceGroup.visible = false;
    spaceImpact.impactGroup.visible = false;
    spaceImpact.meteorGroup.visible = true;

    tempPos.lerpVectors(aerialStartPos, aerialTargetPos, eased);
    tempDir.subVectors(aerialTargetPos, aerialStartPos).normalize();
    spaceImpact.meteorGroup.position.copy(tempPos);
    spaceImpact.meteorGroup.quaternion.setFromUnitVectors(xAxis, tempDir);

    const mScale = 0.44 + eased * 0.28;
    spaceImpact.meteorGroup.scale.setScalar(mScale);
    spaceImpact.setFlameOpacity(1.0);
    capsule.setReentryHeat(0.92);
    spaceImpact.updateClocks(simTime, dt, null, 0);

    skyGlowOverlay.style.opacity = String(t * 0.28);
    zoomBoost = 1.0 + eased * 0.05;
    shakeAmp = 2.5 + eased * 5.5;
  }
  // -----------------------------------------------------------------------
  // STAGE 4: STREET VIEW STEEP DESCENT & ROADSIDE IMPACT (15.4s .. 19.0s)
  // -----------------------------------------------------------------------
  else if (seqTime < STAGE4_END) {
    setLayerVisibility('streetview');
    webglCanvas.style.pointerEvents = 'auto';
    if (transitionFadeOverlay) transitionFadeOverlay.style.opacity = '0';
    entryFlashOverlay.style.opacity = '0';

    const s4Time = seqTime - STAGE3_END;
    if (s4Time < STAGE4_IMPACT_OFFSET) {
      const t = s4Time / STAGE4_IMPACT_OFFSET;
      const eased = Math.pow(t, 1.65);

      spaceImpact.spaceGroup.visible = false;
      spaceImpact.impactGroup.visible = false;
      spaceImpact.meteorGroup.visible = true;
      impactFlashOverlay.style.opacity = '0';

      tempPos.lerpVectors(svStartPos, svImpactPos, eased);
      tempDir.subVectors(svImpactPos, svStartPos).normalize();
      spaceImpact.meteorGroup.position.copy(tempPos);
      spaceImpact.meteorGroup.quaternion.setFromUnitVectors(xAxis, tempDir);

      const mScale = 0.34 + eased * 0.54;
      spaceImpact.meteorGroup.scale.setScalar(mScale);
      spaceImpact.setFlameOpacity(1.0);
      capsule.setReentryHeat(1.0);
      spaceImpact.updateClocks(simTime, dt, null, 0);

      skyGlowOverlay.style.opacity = String(0.18 + Math.pow(t, 1.4) * 0.82);
      shakeAmp = Math.pow(t, 2.0) * 15.0;
      zoomBoost = 1.0 + eased * 0.04;
    } else {
      const impactAge = s4Time - STAGE4_IMPACT_OFFSET;
      if (!impactTriggered) {
        impactTriggered = true;
        spaceImpact.impactGroup.visible = true;
        spaceImpact.spaceGroup.visible = false;
        spaceImpact.setAftermathOpacity(1.0);

        capsule.group.updateMatrixWorld(true);
        capsule.group.getWorldPosition(impactStartPos);
        capsule.group.getWorldQuaternion(impactStartQuat);
        capsule.group.getWorldScale(impactStartScale);
        scene.add(capsule.group);
        capsule.group.position.copy(impactStartPos);
        capsule.group.quaternion.copy(impactStartQuat);
        capsule.group.scale.copy(impactStartScale);
        capsule.contactShadow.visible = true;
      }

      spaceImpact.spaceGroup.visible = false;
      spaceImpact.updateCrater(simTime, impactAge);

      if (!flamesCleared) {
        const flameAlpha = Math.max(0, 1.0 - impactAge / 0.40);
        spaceImpact.setFlameOpacity(flameAlpha);
        spaceImpact.updateClocks(simTime, dt, null, 0);
        capsule.setReentryHeat(flameAlpha);
        if (flameAlpha <= 0.005) {
          flamesCleared = true;
          spaceImpact.meteorGroup.visible = false;
        }
      }

      const settleT = easeOutCubic(Math.min(1, impactAge / 0.65));
      craterEndScale.setScalar(craterCapsuleScale);
      capsule.group.position.lerpVectors(impactStartPos, craterCapsulePos, settleT);
      capsule.group.quaternion.slerpQuaternions(impactStartQuat, IDENTITY_QUAT, settleT);
      capsule.group.scale.lerpVectors(impactStartScale, craterEndScale, settleT);
      capsule.applyOpeningPose(0.0);
      varen.root.visible = false;

      const flashDecay = Math.max(0, 1.0 - impactAge / 0.78);
      const cutFlash = impactAge > 0.92 ? ((impactAge - 0.92) / 0.28) * 0.55 : 0.0;
      impactFlashOverlay.style.opacity = String(Math.min(0.98, flashDecay * flashDecay * 0.96 + cutFlash));
      skyGlowOverlay.style.opacity = String(Math.max(0.0, 1.0 - impactAge / 1.5) * 0.65);
      shakeAmp = Math.max(8.0, (1.0 - impactAge / 1.2) * 26.0);
    }
  }
  // -----------------------------------------------------------------------
  // STAGE 5: CUT BACK TO LIVING ROOM — SHAKY EARTHQUAKE IMPACT (19.0s .. 21.8s)
  // -----------------------------------------------------------------------
  else if (seqTime < STAGE5_END) {
    setLayerVisibility('tv');
    const eqTime = seqTime - STAGE4_END;
    const eqDur = STAGE5_END - STAGE4_END;

    entryFlashOverlay.style.opacity = '0';
    skyGlowOverlay.style.opacity = '0';
    impactFlashOverlay.style.opacity = String(Math.max(0, 1.0 - eqTime / 0.28) * 0.68);
    if (transitionFadeOverlay) {
      const returnFade = eqTime > eqDur - 0.28 ? quinticSmoothstep(eqDur - 0.28, eqDur, eqTime) : 0.0;
      transitionFadeOverlay.style.opacity = String(returnFade * 0.85);
    }
    stageViewport.style.transform = 'translate3d(0, 0, 0) scale(1)';

    const decay = Math.max(0, 1.0 - eqTime / 2.60);
    const shakeIntensity = Math.pow(decay, 1.35) * 1.45;
    const windowFlash = Math.exp(-Math.pow((eqTime - 0.14) / 0.30, 2.0)) * 1.15;
    const tvGlitch = (eqTime > 0.08 && eqTime < 1.38)
      ? Math.sin(((eqTime - 0.08) / 1.30) * Math.PI) * 0.95
      : 0.0;

    if (livingRoom) {
      livingRoom.update(dt, simTime, true, shakeIntensity, {
        zoomT: 0,
        windowFlash,
        tvGlitch,
        startled: eqTime > 0.04
      });
      livingRoom.render(renderer);
    }
    return;
  }
  // -----------------------------------------------------------------------
  // STAGES 6, 7 & 8: HATCHING -> CAPSULE GLITCH CLOAK -> DOORWAY MEETUP
  // -----------------------------------------------------------------------
  else {
    setLayerVisibility('streetview');
    const impactAge = seqTime - (STAGE3_END + STAGE4_IMPACT_OFFSET);

    if (!impactTriggered) {
      impactTriggered = true;
      flamesCleared = true;
      spaceImpact.spaceGroup.visible = false;
      spaceImpact.meteorGroup.visible = false;
      spaceImpact.impactGroup.visible = true;
      spaceImpact.setAftermathOpacity(1.0);
      settleCapsuleInCraterImmediate();
    }

    spaceImpact.spaceGroup.visible = false;
    entryFlashOverlay.style.opacity = '0';
    impactFlashOverlay.style.opacity = '0';
    skyGlowOverlay.style.opacity = '0';
    if (transitionFadeOverlay) {
      const fadeBack = Math.max(0, 1.0 - (seqTime - STAGE5_END) / 0.26);
      transitionFadeOverlay.style.opacity = String(fadeBack * 0.85);
    }

    // Stage 6: Capsule Knocks, Opens & Tucked VAREN Hops Clear In Front (21.8s .. 27.0s)
    if (seqTime < STAGE6_END) {
      const hTime = seqTime - STAGE5_END;
      const bowlCenterY = craterCapsulePos.y;

      spaceImpact.impactGroup.visible = true;
      spaceImpact.setAftermathOpacity(1.0);
      spaceImpact.updateCrater(simTime, impactAge);

      capsule.group.visible = true;
      capsule.contactShadow.visible = true;
      capsule.group.scale.setScalar(craterCapsuleScale);
      capsule.setCloakGlitch(0.0, 1.0, simTime, 0);

      varen.setOpacity(1.0);
      girl.root.visible = false;
      girl.contactShadow.visible = false;

      // Substage 6.1 (0.0s - 1.0s): Internal Knock & Wobble
      if (hTime < 1.0) {
        capsule.applyOpeningPose(0.0);
        const k1 = knockPulse(hTime, 0.14, 0.26, 0.055, 0.022);
        const k2 = knockPulse(hTime, 0.45, 0.26, -0.072, 0.028);
        const k3 = knockPulse(hTime, 0.74, 0.26, 0.088, -0.032);
        capsule.group.quaternion.copy(IDENTITY_QUAT);
        capsule.group.rotation.z = k1.rz + k2.rz + k3.rz;
        capsule.group.rotation.x = k1.rx + k2.rx + k3.rx;
        capsule.group.position.set(
          craterCapsulePos.x,
          craterCapsulePos.y + (k1.dy + k2.dy + k3.dy) * unitScale,
          craterCapsulePos.z
        );
        varen.root.visible = false;
        varen.setLegsVisible(false);
      } else {
        capsule.group.rotation.z *= Math.max(0, 1 - dt * 10);
        capsule.group.rotation.x *= Math.max(0, 1 - dt * 10);
        capsule.group.position.copy(craterCapsulePos);

        // Capsule open (1.0s..2.1s) -> stay open -> seal shut cleanly (3.65s..5.00s)
        let targetOpen = 0.0;
        if (hTime < 2.10) {
          targetOpen = quinticSmoothstep(1.0, 2.10, hTime);
        } else if (hTime < 3.65) {
          targetOpen = 1.0;
        } else if (hTime < 5.00) {
          targetOpen = 1.0 - quinticSmoothstep(3.65, 5.00, hTime);
        }
        capsule.applyOpeningPose(targetOpen);
        const openAmt = capsule.getOpenAmount();

        // Substage 6.2 (1.0s - 2.35s): Shells open & tucked VAREN peeks inside cavity (legs hidden -> zero protrusion)
        if (hTime < 2.35) {
          varen.root.visible = openAmt > 0.05;
          varen.setLegsVisible(false);
          varen.contactShadow.visible = false;
          varen.root.scale.setScalar(varenInteriorScale);
          varen.root.rotation.y = 0;
          varen.state.action = 'crouch';
          varen.state.wingUnfurl = 0.0;
          varen.state.landingSquash = 0.0;
          varen.state.eyeTracking = false;

          const seatY = bowlCenterY - 0.16 * craterCapsuleScale;
          if (openAmt <= 0.60) {
            varen.root.position.set(craterCapsulePos.x, seatY, craterCapsulePos.z + 0.08 * craterCapsuleScale);
            varen.state.crouchDepth = 1.0;
            varen.state.emotion = 'surprised';
            varen.state.scriptedHeadYaw = 0;
            varen.state.scriptedHeadRoll = 0;
            varen.state.scriptedHeadPitch = -0.10;
          } else {
            const peekT = quinticSmoothstep(1.55, 2.10, hTime);
            varen.root.position.set(
              craterCapsulePos.x,
              seatY + 0.24 * craterCapsuleScale * peekT,
              craterCapsulePos.z + 0.18 * craterCapsuleScale * peekT
            );
            varen.state.crouchDepth = 1.0 - 0.28 * peekT;
            varen.state.emotion = hTime < 1.85 ? 'surprised' : 'thinking';
            const lookPhase = Math.max(0, (hTime - 1.75) / (2.35 - 1.75));
            const pan = Math.sin(lookPhase * Math.PI * 2.0) * Math.sin(lookPhase * Math.PI);
            varen.state.scriptedHeadYaw = pan * 0.52;
            varen.state.scriptedHeadRoll = -pan * 0.14;
            varen.state.scriptedHeadPitch = -0.06 * (1 - lookPhase);
          }
        }
        // Substage 6.3a (2.35s - 2.55s): Anticipation Crouch inside capsule
        else if (hTime < 2.55) {
          const antU = quinticSmoothstep(2.35, 2.55, hTime);
          varen.root.visible = true;
          varen.setLegsVisible(false);
          varen.contactShadow.visible = false;
          varen.root.scale.setScalar(varenInteriorScale);
          varen.root.rotation.y = 0;
          varen.state.action = 'crouch';
          varen.state.emotion = 'excited';
          varen.state.crouchDepth = 0.72 + 0.28 * antU;
          varen.state.wingUnfurl = 0.14 * antU;
          varen.state.scriptedHeadYaw = 0;
          varen.state.scriptedHeadRoll = 0;
          varen.state.scriptedHeadPitch = 0.12 * antU;
          varen.root.position.set(
            craterCapsulePos.x,
            bowlCenterY + 0.04 * craterCapsuleScale * (1.0 - antU),
            craterCapsulePos.z + 0.18 * craterCapsuleScale
          );
        }
        // Substage 6.3b (2.55s - 3.30s): High Forward Parabolic Arc + Scale Ease to Hero Size
        else if (hTime < 3.30) {
          const hopU = (hTime - 2.55) / (3.30 - 2.55);
          const hopEase = easeOutCubic(hopU);
          const yStart = bowlCenterY;
          const zStart = craterCapsulePos.z + 0.25 * craterCapsuleScale;
          const hExtra = 2.85 * unitScale;
          const yPos = THREE.MathUtils.lerp(yStart, varenLandPos.y, hopU) + 4.0 * hExtra * hopU * (1.0 - hopU);

          varen.root.visible = true;
          varen.setLegsVisible(true);
          varen.contactShadow.visible = false;
          varen.root.scale.setScalar(THREE.MathUtils.lerp(varenInteriorScale, varenBaseScale, hopEase));
          varen.root.rotation.y = 0;
          varen.root.position.set(
            THREE.MathUtils.lerp(craterCapsulePos.x, varenLandPos.x, hopU),
            yPos,
            THREE.MathUtils.lerp(zStart, varenLandPos.z, hopU)
          );
          varen.state.action = 'jump';
          varen.state.emotion = 'excited';
          varen.state.wingUnfurl = easeOutCubic(Math.min(1.0, hopU * 1.35));
          varen.state.scriptedHeadYaw = 0;
          varen.state.scriptedHeadRoll = 0;
          varen.state.scriptedHeadPitch = 0;
        }
        // Substage 6.3c (3.30s - 3.55s): Landing Squash cleanly in front of capsule
        else if (hTime < 3.55) {
          const landU = (hTime - 3.30) / (3.55 - 3.30);
          varen.root.visible = true;
          varen.setLegsVisible(true);
          varen.contactShadow.visible = true;
          varen.root.scale.setScalar(varenBaseScale);
          varen.root.rotation.y = 0;
          varen.root.position.copy(varenLandPos);
          varen.state.action = 'land';
          varen.state.emotion = 'happy';
          varen.state.landingSquash = Math.sin(landU * Math.PI);
          varen.state.wingUnfurl = 1.0;
        }
        // Substage 6.4 (3.55s - 5.20s): Happy Wave Greeting while Shell Seals Shut
        else {
          varen.root.visible = true;
          varen.setLegsVisible(true);
          varen.contactShadow.visible = true;
          varen.root.scale.setScalar(varenBaseScale);
          varen.root.rotation.y = 0;
          varen.root.position.copy(varenLandPos);
          varen.state.action = 'wave';
          varen.state.emotion = 'happy';
          varen.state.wingUnfurl = 1.0;
          varen.state.eyeTracking = true;
        }
      }
    }
    // Stage 7: Capsule Digital Glitch & Stealth Cloak + Crater Fade-Out (27.0s .. 28.6s)
    else if (seqTime < STAGE7_END) {
      const gTime = seqTime - STAGE6_END;
      const glitchDur = 1.15;
      const craterFadeDur = 1.35;

      capsule.applyOpeningPose(0.0);
      capsule.group.quaternion.copy(IDENTITY_QUAT);
      capsule.group.scale.setScalar(craterCapsuleScale);

      varen.root.visible = true;
      varen.setLegsVisible(true);
      varen.contactShadow.visible = true;
      varen.root.position.copy(varenLandPos);
      varen.root.scale.setScalar(varenBaseScale);
      varen.setOpacity(1.0);
      varen.state.action = 'idle';
      varen.state.emotion = 'happy';
      varen.state.wingUnfurl = 1.0;
      varen.state.eyeTracking = true;

      girl.root.visible = false;
      girl.contactShadow.visible = false;

      if (gTime < craterFadeDur) {
        const craterAlpha = 1.0 - quinticSmoothstep(0.10, craterFadeDur, gTime);
        spaceImpact.impactGroup.visible = craterAlpha > 0.005;
        spaceImpact.setAftermathOpacity(craterAlpha);
        spaceImpact.updateCrater(simTime, impactAge);
      } else {
        spaceImpact.impactGroup.visible = false;
        spaceImpact.setAftermathOpacity(0.0);
      }

      if (gTime < glitchDur) {
        const gu = gTime / glitchDur;
        let glitchOpacity;
        if (gu < 0.28) {
          glitchOpacity = THREE.MathUtils.lerp(0.95, 0.15, gu / 0.28);
        } else if (gu < 0.56) {
          glitchOpacity = THREE.MathUtils.lerp(0.15, 0.72, (gu - 0.28) / 0.28);
        } else {
          glitchOpacity = THREE.MathUtils.lerp(0.72, 0.0, (gu - 0.56) / 0.44);
        }
        const jitterX = (Math.sin(simTime * 115.0) + Math.cos(simTime * 173.0)) * 0.14 * unitScale * Math.sin(gu * Math.PI);
        capsule.group.visible = true;
        capsule.contactShadow.visible = glitchOpacity > 0.04;
        capsule.group.position.set(craterCapsulePos.x + jitterX, craterCapsulePos.y, craterCapsulePos.z);
        capsule.setCloakGlitch(Math.sin(gu * Math.PI), glitchOpacity, simTime, Math.sin(gu * Math.PI) * 1.35);
      } else {
        capsule.group.visible = false;
        capsule.contactShadow.visible = false;
        capsule.setCloakGlitch(0.0, 0.0, simTime, 0);
      }
    }
    // Stage 8: VAREN Walks to Red-Circled Doorway & Stays -> Girl Emerges & Greets (28.6s .. 37.4s)
    else if (seqTime < STAGE8_END) {
      capsule.group.visible = false;
      capsule.contactShadow.visible = false;
      spaceImpact.impactGroup.visible = false;

      const mTime = seqTime - STAGE7_END;
      const varTurnDur = 0.30;
      const varWalkDur = 1.75;
      const varArrivalDur = varTurnDur + varWalkDur + 0.55; // 2.60s (28.6s .. 31.2s)
      const girlWalkDur = 2.20; // 31.2s .. 33.4s
      const greetDur = 2.20;    // 33.4s .. 35.6s (+ 1.8s happy idle until 37.4s)
      const doorwayVarenScale = varenBaseScale * 0.86;

      varen.root.visible = true;
      varen.setLegsVisible(true);
      varen.contactShadow.visible = true;
      varen.setOpacity(1.0);
      varen.state.wingUnfurl = 1.0;

      // Pickup Dialogue lines in Street View (Stage 8)
      if (mTime < 2.6) {
        updatePickupDialogue(null, '');
      } else if (mTime < 4.7) {
        updatePickupDialogue('VAREN', "Hey Ambrin! I'm finally here — right on time ✨");
      } else if (mTime < 6.8) {
        updatePickupDialogue('Ambrin', 'Wait… did you really just drop out of the stars?!');
      } else {
        updatePickupDialogue('VAREN', 'Hop on — tonight we chase the moonlight together!');
      }

      // Substage 8.1 (28.6s .. 31.2s): VAREN walks to varenWaitPos beside doorway & stays
      if (mTime < varArrivalDur) {
        girl.root.visible = false;
        girl.contactShadow.visible = false;
        girl.setOpacity(0.0);
        varen.state.eyeTracking = false;
        varen.state.scriptedHeadYaw = 0;
        varen.state.scriptedHeadRoll = 0;
        varen.state.scriptedHeadPitch = 0;

        if (mTime < varTurnDur) {
          varen.root.position.copy(varenLandPos);
          varen.root.scale.setScalar(varenBaseScale);
          varen.state.action = 'idle';
          varen.state.emotion = 'happy';
          const targetYaw = Math.atan2(houseRampPos.x - varenLandPos.x, houseRampPos.z - varenLandPos.z);
          varen.root.rotation.y = lerpYaw(varen.root.rotation.y, targetYaw, Math.min(1, dt * 9.0));
        } else if (mTime < varTurnDur + varWalkDur) {
          const u = Math.min(1, (mTime - varTurnDur) / varWalkDur);
          varen.state.action = 'walk';
          varen.state.emotion = 'happy';

          if (u < 0.52) {
            const s = u / 0.52;
            tempPos.lerpVectors(varenLandPos, houseRampPos, s);
            tempDir.subVectors(houseRampPos, varenLandPos);
          } else {
            const s = (u - 0.52) / 0.48;
            tempPos.lerpVectors(houseRampPos, varenWaitPos, s);
            tempDir.subVectors(varenWaitPos, houseRampPos);
          }
          varen.root.position.copy(tempPos);

          const moveYaw = Math.atan2(tempDir.x, tempDir.z);
          varen.root.rotation.y = lerpYaw(varen.root.rotation.y, moveYaw, Math.min(1, dt * 8.5));
          varen.root.scale.setScalar(THREE.MathUtils.lerp(varenBaseScale, doorwayVarenScale, u));
        } else {
          varen.root.position.copy(varenWaitPos);
          varen.root.scale.setScalar(doorwayVarenScale);
          const doorYaw = Math.atan2(doorwayInteriorPos.x - varenWaitPos.x, doorwayInteriorPos.z - varenWaitPos.z);
          varen.root.rotation.y = lerpYaw(varen.root.rotation.y, doorYaw, Math.min(1, dt * 8.0));
          varen.state.action = 'wave';
          varen.state.emotion = 'excited';
        }
      }
      // Substage 8.2 (31.2s .. 33.4s): Girl emerges from inside dark red-circled doorway down ramp
      else if (mTime < varArrivalDur + girlWalkDur) {
        const gTime = mTime - varArrivalDur;
        const u = Math.min(1, gTime / girlWalkDur);
        const fadeAlpha = Math.min(1, gTime / 0.45);

        varen.root.position.copy(varenWaitPos);
        varen.root.scale.setScalar(doorwayVarenScale);

        girl.root.visible = true;
        girl.contactShadow.visible = true;
        girl.setOpacity(fadeAlpha);
        girlAction = 'walk';

        if (u < 0.34) {
          const s = u / 0.34;
          tempPos.lerpVectors(doorwayInteriorPos, houseDoorwayPos, s);
          tempDir.subVectors(houseDoorwayPos, doorwayInteriorPos);
        } else {
          const s = (u - 0.34) / 0.66;
          tempPos.lerpVectors(houseDoorwayPos, rampBottomPos, s);
          tempDir.subVectors(rampBottomPos, houseDoorwayPos);
        }
        girl.root.position.copy(tempPos);
        girl.root.scale.setScalar(girlBaseScale * THREE.MathUtils.lerp(0.68, 0.88, u));

        const walkYaw = Math.atan2(tempDir.x, tempDir.z);
        girl.root.rotation.y = lerpYaw(girl.root.rotation.y, walkYaw, Math.min(1, dt * 9.0));

        const watchYaw = Math.atan2(girl.root.position.x - varenWaitPos.x, girl.root.position.z - varenWaitPos.z);
        varen.root.rotation.y = lerpYaw(varen.root.rotation.y, watchYaw, Math.min(1, dt * 7.5));
        varen.state.action = 'wave';
        varen.state.emotion = 'excited';
        varen.state.eyeTracking = false;
      }
      // Substage 8.3 (33.4s .. 35.6s): Both greet each other warmly
      else if (mTime < varArrivalDur + girlWalkDur + greetDur) {
        varen.root.position.copy(varenWaitPos);
        varen.root.scale.setScalar(doorwayVarenScale);

        girl.root.visible = true;
        girl.contactShadow.visible = true;
        girl.root.position.copy(girlMeetPos);
        girl.root.scale.setScalar(girlBaseScale * 0.88);
        girl.setOpacity(1.0);
        girlAction = 'greet';

        const towardVarenYaw = Math.atan2(varenWaitPos.x - girlMeetPos.x, varenWaitPos.z - girlMeetPos.z);
        girl.root.rotation.y = lerpYaw(girl.root.rotation.y, towardVarenYaw * 0.48, Math.min(1, dt * 7.0));

        const towardGirlYaw = Math.atan2(girlMeetPos.x - varenWaitPos.x, girlMeetPos.z - varenWaitPos.z);
        varen.root.rotation.y = lerpYaw(varen.root.rotation.y, towardGirlYaw * 0.58, Math.min(1, dt * 7.0));
        varen.state.action = 'wave';
        varen.state.emotion = 'happy';
        varen.state.eyeTracking = true;
      }
      // Substage 8.4 (35.6s .. 37.4s): 1.8s happy idle together before Platina 100 Ride
      else {
        varen.root.position.copy(varenWaitPos);
        varen.root.scale.setScalar(doorwayVarenScale);

        girl.root.visible = true;
        girl.contactShadow.visible = true;
        girl.root.position.copy(girlMeetPos);
        girl.root.scale.setScalar(girlBaseScale * 0.88);
        girl.setOpacity(1.0);
        girlAction = 'idle';

        const towardVarenYaw = Math.atan2(varenWaitPos.x - girlMeetPos.x, varenWaitPos.z - girlMeetPos.z);
        girl.root.rotation.y = lerpYaw(girl.root.rotation.y, towardVarenYaw * 0.34, Math.min(1, dt * 5.0));

        const towardGirlYaw = Math.atan2(girlMeetPos.x - varenWaitPos.x, girlMeetPos.z - varenWaitPos.z);
        varen.root.rotation.y = lerpYaw(varen.root.rotation.y, towardGirlYaw * 0.38, Math.min(1, dt * 5.0));
        varen.state.action = 'idle';
        varen.state.emotion = 'happy';
        varen.state.eyeTracking = true;
      }
    }
    // Stage 9: Platina 100 Motorcycle Ride — Walk & Mount -> Engine Start -> Ride Left Off-Screen -> Beach (37.4s+)
    else {
      capsule.group.visible = false;
      capsule.contactShadow.visible = false;
      spaceImpact.impactGroup.visible = false;

      const fTime = seqTime - STAGE8_END;
      const doorwayVarenScale = varenBaseScale * 0.86;
      const doorwayGirlScale = girlBaseScale * 0.88;

      varen.setLegsVisible(true);
      varen.state.eyeTracking = false;
      varen.setOpacity(1.0);
      girl.setOpacity(1.0);
      girl.root.visible = true;
      varen.root.visible = true;
      if (platinaBike && platinaBike.bikeGroup) platinaBike.bikeGroup.visible = true;

      // Phase A (0.0s .. 1.2s): Walk over to the real parked bike on Street View (platina100 still hidden -> ZERO double bike)
      if (fTime < 1.2) {
        if (varen.root.parent !== scene) scene.add(varen.root);
        if (girl.root.parent !== scene) scene.add(girl.root);
        setParkedBikeHiddenOnMap(false);
        if (platinaBike && platinaBike.bikeGroup) {
          if (platinaBike.bikePlane) platinaBike.bikePlane.visible = false;
          if (platinaBike.contactShadow) platinaBike.contactShadow.visible = false;
          platinaBike.bikeGroup.position.copy(parkedBikePos);
          platinaBike.bikeGroup.scale.setScalar(bikeScale);
          platinaBike.bikeGroup.rotation.set(0, 0, 0);
          if (platinaBike.headlightMesh) platinaBike.headlightMesh.visible = false;
          if (typeof platinaBike.updateExhaust === 'function') {
            platinaBike.updateExhaust(dt, false, parkedBikePos, unitScale);
          }
        }

        const walkU = quinticSmoothstep(0.0, 1.05, fTime);
        const hopU = fTime > 0.92 ? Math.sin(((fTime - 0.92) / 0.28) * Math.PI * 0.5) : 0.0;

        const targetVarenX = parkedBikePos.x + 0.02 * bikeScale;
        const targetVarenY = parkedBikePos.y + 0.43 * bikeScale * hopU;
        const targetVarenZ = parkedBikePos.z + 0.06 * bikeScale;

        const targetGirlX = parkedBikePos.x + 0.34 * bikeScale;
        const targetGirlY = parkedBikePos.y + 0.49 * bikeScale * hopU;
        const targetGirlZ = parkedBikePos.z + 0.07 * bikeScale;

        if (fTime >= 0.4 && fTime < 3.8) {
          updatePickupDialogue('Ambrin', "Alright, I'm ready — let's go!");
        } else {
          updatePickupDialogue(null, '');
        }

        varen.root.position.set(
          THREE.MathUtils.lerp(varenWaitPos.x, targetVarenX, walkU),
          THREE.MathUtils.lerp(varenWaitPos.y, targetVarenY, walkU),
          THREE.MathUtils.lerp(varenWaitPos.z, targetVarenZ, walkU)
        );
        girl.root.position.set(
          THREE.MathUtils.lerp(girlMeetPos.x, targetGirlX, walkU),
          THREE.MathUtils.lerp(girlMeetPos.y, targetGirlY, walkU),
          THREE.MathUtils.lerp(girlMeetPos.z, targetGirlZ, walkU)
        );

        varen.root.scale.setScalar(doorwayVarenScale);
        girl.root.scale.setScalar(doorwayGirlScale);
        varen.root.rotation.y = lerpYaw(varen.root.rotation.y, -Math.PI * 0.44, Math.min(1, dt * 8.0));
        girl.root.rotation.y = lerpYaw(girl.root.rotation.y, -Math.PI * 0.42, Math.min(1, dt * 8.0));

        varen.state.action = fTime < 1.0 ? 'walk' : 'ride';
        varen.state.emotion = 'happy';
        varen.state.wingUnfurl = THREE.MathUtils.lerp(1.0, 0.25, walkU);
        girlAction = fTime < 1.0 ? 'walk' : 'ride';

        varen.contactShadow.visible = fTime < 0.95;
        girl.contactShadow.visible = fTime < 0.95;
      }
      // Phase B & C (1.2s .. 5.0s+): Erase original map bike -> Reveal platina100 -> Accelerate Left Off-Screen
      else {
        varen.contactShadow.visible = false;
        girl.contactShadow.visible = false;
        setParkedBikeHiddenOnMap(true);

        if (platinaBike && platinaBike.bikeGroup) {
          if (platinaBike.bikePlane) platinaBike.bikePlane.visible = true;
          if (platinaBike.contactShadow) platinaBike.contactShadow.visible = true;
          const bg = platinaBike.bikeGroup;
          if (varen.root.parent !== bg) bg.add(varen.root);
          if (girl.root.parent !== bg) bg.add(girl.root);

          // Seated cleanly back on front rider saddle (VAREN) & raised rear pillion saddle (Gurl — zero wheel clipping)
          varen.root.position.set(0.02, 0.43, 0.06);
          varen.root.scale.setScalar((doorwayVarenScale * 1.02) / Math.max(0.01, bikeScale));
          varen.root.rotation.set(0, -Math.PI * 0.46, 0);

          girl.root.position.set(0.34, 0.49, 0.07);
          girl.root.scale.setScalar((doorwayGirlScale * 1.02) / Math.max(0.01, bikeScale));
          girl.root.rotation.set(0, -Math.PI * 0.45, 0);

          varen.state.action = 'ride';
          varen.state.emotion = 'happy';
          varen.state.wingUnfurl = 0.0;
          girlAction = 'ride';

          if (fTime < 3.8) {
            updatePickupDialogue('Ambrin', "Hold tight? You're the one flying this bike!");
          } else {
            updatePickupDialogue(null, '');
          }

          // Engine start illumination & subtle rhythmic engine jitter (fTime >= 1.35)
          const engineOn = fTime >= 1.35;
          const beamU = engineOn ? Math.min(1.0, (fTime - 1.35) / 0.45) : 0.0;
          if (platinaBike.headlightMesh) platinaBike.headlightMesh.visible = beamU > 0.01;
          if (platinaBike.headlightMat) platinaBike.headlightMat.opacity = beamU * (0.78 + Math.sin(simTime * 22.0) * 0.06);

          const jitterY = engineOn ? Math.sin(simTime * 40.0) * 0.008 * bikeScale : 0.0;

          // Accelerate smoothly to the left off-screen (fTime 2.2s .. 5.0s, easeInQuad)
          const rideT = Math.max(0, (fTime - 2.2) / 2.8);
          const rideClamped = Math.min(1.0, rideT);
          const rideEase = rideClamped * rideClamped;
          const curX = THREE.MathUtils.lerp(parkedBikePos.x, -halfW * 1.65, rideEase);
          bg.position.set(curX, parkedBikePos.y + jitterY, parkedBikePos.z);
          bg.scale.setScalar(bikeScale);
          bg.rotation.z = Math.sin(Math.min(1, rideClamped * 2.5) * Math.PI * 0.5) * 0.025;

          // Emit rear tire roadside dust & exhaust burst
          tempPos.set(curX + 0.56 * bikeScale, parkedBikePos.y + 0.14 * bikeScale, parkedBikePos.z);
          if (typeof platinaBike.updateExhaust === 'function') {
            platinaBike.updateExhaust(dt, engineOn && curX > -halfW * 1.45, tempPos, unitScale);
          }
        }
      }

      // Soft black fade (0.9s) and navigate cleanly to efill.html?autoplay=1 right at 1:00.0
      if (fTime >= 4.2) {
        webglCanvas.style.pointerEvents = 'none';
        const fadeOut = Math.min(1.0, (fTime - 4.2) / 0.9);
        if (beachRedirectOverlay) {
          beachRedirectOverlay.style.opacity = fadeOut.toFixed(3);
        }
        if ((fTime >= 5.1 || getMusicTime(18.0 + seqTime) >= 60.0) && !beachRedirectTriggered) {
          beachRedirectTriggered = true;
          const searchParams = typeof window !== 'undefined' && window.location ? new URLSearchParams(window.location.search) : null;
          if (!searchParams || !searchParams.has('noredirect')) {
            navigateNextScene('efill.html?autoplay=1');
          }
        }
      }
    }

    if (varen.root.visible) {
      varen.update(simTime, dt);
      if (varen.contactShadow.visible && varen.root.parent === scene) {
        varen.contactShadow.position.set(varen.root.position.x, varen.root.position.y - 0.03 * unitScale, varen.root.position.z);
        varen.contactShadow.scale.setScalar(varen.root.scale.x * 2.1);
      }
    }

    if (girl.root.visible) {
      updateGirlAnimation(girl, girlAction, simTime, dt);
      if (girl.contactShadow.visible && girl.root.parent === scene) {
        girl.contactShadow.position.set(girl.root.position.x, girl.root.position.y - 0.03 * unitScale, girl.root.position.z);
        girl.contactShadow.scale.setScalar(girl.root.scale.x * 1.45);
      }
    }
  }

  // Apply kinetic tremor & zoom boost to viewport
  if (shakeAmp > 0.05 || Math.abs(zoomBoost - 1.0) > 0.001) {
    const sx = (Math.sin(simTime * 57.0) + Math.cos(simTime * 83.0)) * shakeAmp * 0.5;
    const sy = (Math.cos(simTime * 61.0) + Math.sin(simTime * 79.0)) * shakeAmp * 0.5;
    stageViewport.style.transform = `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, 0) scale(${zoomBoost.toFixed(4)})`;
  } else {
    stageViewport.style.transform = 'translate3d(0, 0, 0) scale(1)';
  }

  if (renderer && scene && camera) {
    renderer.render(scene, camera);
    if (!readyNotified) {
      readyNotified = true;
      notifySceneReady();
    }
  }
}

// =========================================================================
// UI BINDINGS & STARTUP
// =========================================================================
function bindUI() {
  const mapBlocker = document.getElementById('map-interaction-blocker');
  if (mapBlocker) {
    mapBlocker.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
    mapBlocker.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  }
  btnReplay.addEventListener('click', () => restartSequence(stageMode));
  btnStageFull.addEventListener('click', () => restartSequence('full'));
  btnStageSpace.addEventListener('click', () => restartSequence('space'));
  if (btnStageSat) btnStageSat.addEventListener('click', () => restartSequence('satellite'));
  if (btnStageAerial) btnStageAerial.addEventListener('click', () => restartSequence('aerial'));
  btnStageSv.addEventListener('click', () => restartSequence('streetview'));
  if (btnStageHatch) btnStageHatch.addEventListener('click', () => restartSequence('hatch'));
  if (btnStageMeet) btnStageMeet.addEventListener('click', () => restartSequence('meet'));
  if (btnStageRide) btnStageRide.addEventListener('click', () => restartSequence('ride'));
  if (btnStageTv) btnStageTv.addEventListener('click', () => restartSequence('tv'));

  window.addEventListener('pointermove', (e) => {
    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = -(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1;
    if (varen) {
      varen.state.mouseNDC.x = nx;
      varen.state.mouseNDC.y = ny;
      varen.state.lookTarget.x += (nx - varen.state.lookTarget.x) * 0.15;
      varen.state.lookTarget.y += (ny - varen.state.lookTarget.y) * 0.15;
    }
    if (girl) {
      girl.lookSmooth.x += (nx - girl.lookSmooth.x) * 0.12;
      girl.lookSmooth.y += (ny - girl.lookSmooth.y) * 0.12;
    }
  });

  btnSettings.addEventListener('click', () => {
    apiKeyInput.value = localStorage.getItem(STORAGE_KEY) || '';
    apiModal.classList.remove('hidden');
    setTimeout(() => apiKeyInput.focus(), 40);
  });

  btnCloseModal.addEventListener('click', () => apiModal.classList.add('hidden'));
  apiModal.addEventListener('click', (e) => {
    if (e.target === apiModal) apiModal.classList.add('hidden');
  });

  btnUsePreview.addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY);
    usePreviewMode();
    apiModal.classList.add('hidden');
    showToast('Switched to Free Preview Mode');
  });

  apiKeyForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const key = apiKeyInput.value.trim();
    if (!key) {
      showToast('Please enter a valid API key');
      return;
    }
    localStorage.setItem(STORAGE_KEY, key);
    apiModal.classList.add('hidden');
    loadGoogleMapsApi(key);
  });

  btnHideUi.addEventListener('click', () => {
    uiPill.classList.add('opacity-0', 'translate-y-4', 'pointer-events-none');
    btnShowUi.classList.remove('opacity-0', 'pointer-events-none');
  });

  btnShowUi.addEventListener('click', () => {
    uiPill.classList.remove('opacity-0', 'translate-y-4', 'pointer-events-none');
    btnShowUi.classList.add('opacity-0', 'pointer-events-none');
  });

  window.addEventListener('resize', updateResponsiveTrajectories);
  window.addEventListener('orientationchange', updateResponsiveTrajectories);
}

window.addEventListener('load', () => {
  initThree();
  bindUI();

  const savedKey = localStorage.getItem(STORAGE_KEY);
  if (savedKey) {
    loadGoogleMapsApi(savedKey);
  }

  let startedLoop = false;
  createLandscapeGate({
    onStart: () => {
      landscapeBlocked = false;
      updateResponsiveTrajectories();
      if (!startedLoop) {
        startedLoop = true;
        restartSequence('full');
        animate();
      }
    },
    onPause: () => {
      landscapeBlocked = true;
    },
    onResume: () => {
      landscapeBlocked = false;
      updateResponsiveTrajectories();
    },
    onResize: () => {
      updateResponsiveTrajectories();
    }
  });
});
