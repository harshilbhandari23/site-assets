import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

// One scale for both models so they keep their relative sizes from the lens.
// The toy is 0.097 m tall as exported, which makes it about 24 cm in the room.
const MODEL_SCALE = 2.5;
const SHADOW_SIZE = 0.32;      // Metres.
const TRANSITION_SPEED = 10;   // Same default as the lens's "speed" input.
const FLASH_TIME = 12.333;     // Seconds into the clip: FLASH_START / 24 in tools/export_toy.py.
const CLIP_SECONDS = 13.5;     // The clip's length: CLIP_END / 24 in tools/export_toy.py.

const $ = (id) => document.getElementById(id);
const ui = { hint: $('hint'), startAr: $('startAr'), iosAr: $('iosAr'), replace: $('replace'), exitAr: $('exitAr'), website: $('website'), prompt: $('prompt'), flash: $('flash') };
const setHint = (text) => { ui.hint.textContent = text; };

// --- Renderer and scene -----------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.xr.enabled = true;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.01, 50);

// Frames the on-screen view. Tall screens need the camera further back so the
// toy stays in shot when it walks to the side (about 0.19 m from centre).
// Also restores the view after AR, which moves this camera.
function frameCamera() {
  camera.aspect = innerWidth / innerHeight;
  const halfHeightPerMetre = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const distance = Math.max(0.6, 0.19 / (halfHeightPerMetre * camera.aspect));
  camera.position.set(0, 0.16, distance);
  camera.lookAt(0, 0.1, 0);
  camera.updateProjectionMatrix();
}
frameCamera();

// `root` is what gets placed in the room; models and shadow live inside it.
const root = new THREE.Group();
scene.add(root);

// Soft contact shadow, standing in for the lens's Matte Shadow object.
function makeShadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(SHADOW_SIZE, SHADOW_SIZE),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.001;
  return mesh;
}
root.add(makeShadow());

// Placement reticle, shown on detected surfaces until the toy is placed.
const reticle = new THREE.Mesh(
  new THREE.RingGeometry(0.07, 0.09, 40).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xffffff })
);
reticle.matrixAutoUpdate = false;
reticle.visible = false;
scene.add(reticle);

// --- Models -----------------------------------------------------------------
// Scale a model, sit it on y=0, and centre it, so the parent's scale can
// animate around the model's base. Mirrors the lens's scale swap.
function normalise(model) {
  model.scale.multiplyScalar(MODEL_SCALE);
  const fitted = new THREE.Box3().setFromObject(model);
  const centre = fitted.getCenter(new THREE.Vector3());
  model.position.x -= centre.x;
  model.position.z -= centre.z;
  model.position.y -= fitted.min.y;
  const holder = new THREE.Group();
  holder.add(model);
  return holder;
}

const mixers = [];
let toyAction = null;
async function loadModel(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  gltf.scene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  const holder = normalise(gltf.scene);
  if (gltf.animations.length) {
    const mixer = new THREE.AnimationMixer(gltf.scene);
    // Plays once and holds the last pose, like the lens's "Single" playback mode.
    toyAction = mixer.clipAction(gltf.animations[0]);
    toyAction.setLoop(THREE.LoopOnce);
    toyAction.clampWhenFinished = true;
    mixers.push(mixer);
  }
  root.add(holder);
  return holder;
}

// --- Tap-to-swap transition, ported from "Transistion script.js" ------------
// As in the lens, object1 is the sleeping box and object2 is the toy.
let object1, object2;
let currentT = 0;
let targetT = 0;

function updatePrompt() {
  ui.prompt.hidden = !(object1 && root.visible && targetT === 0);
}

// Waking the box plays the animation once, and the website button then stays
// on screen, so later taps on the 3D scene do nothing.
function wake() {
  if (targetT === 1) return;
  targetT = 1;
  flashDone = false;
  toyAction.reset().play();
  updatePrompt();
  // A timer rather than the clip's end, so the button still comes up if rendering stalls.
  cardTimer = setTimeout(() => { ui.website.hidden = false; }, CLIP_SECONDS * 1000);
}
let cardTimer = null;

// Back to the sleeping box straight away, with no transition.
function resetToSleep() {
  targetT = 0;
  currentT = 0;
  toyAction?.stop();
  clearTimeout(cardTimer);
  ui.website.hidden = true;
  updatePrompt();
}

// Full-screen flash as the toy takes the picture, on top of the flash in the scene.
let flashDone = false;
function updateFlash() {
  if (flashDone || !toyAction?.isRunning() || toyAction.time < FLASH_TIME) return;
  flashDone = true;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  ui.flash.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 800, easing: 'ease-out' });
}

function updateTransition(dt) {
  currentT = THREE.MathUtils.lerp(currentT, targetT, Math.min(dt * TRANSITION_SPEED, 1));
  object1.scale.setScalar(1 - currentT);
  object2.scale.setScalar(currentT);
  object1.visible = currentT < 0.99;
  object2.visible = currentT > 0.01;
}

// --- AR session -------------------------------------------------------------
let hitTestSource = null;
let placed = false;

function setPlaced(value) {
  placed = value;
  root.visible = value;
  ui.replace.hidden = !value;
  setHint(value ? '' : 'Point at the floor or a table, then tap to place');
  resetToSleep();
}

function onSelect() {
  if (placed) { wake(); return; }
  if (!reticle.visible) return;
  root.position.setFromMatrixPosition(reticle.matrix);
  // Turn to face the viewer, keeping the model upright.
  const cam = renderer.xr.getCamera();
  const camPos = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
  root.rotation.set(0, Math.atan2(camPos.x - root.position.x, camPos.z - root.position.z), 0);
  root.scale.setScalar(1);
  setPlaced(true);
}

async function startAr() {
  let session;
  try {
    session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['dom-overlay'],
      domOverlay: { root: $('overlay') },
    });
  } catch (err) {
    setHint(`Could not start AR: ${err.message}`);
    return;
  }
  renderer.xr.setReferenceSpaceType('local');
  await renderer.xr.setSession(session);
  const viewer = await session.requestReferenceSpace('viewer');
  hitTestSource = await session.requestHitTestSource({ space: viewer });
  session.addEventListener('select', onSelect);
  session.addEventListener('end', onSessionEnd);
  ui.startAr.hidden = true;
  ui.exitAr.hidden = false;
  setPlaced(false);
}

function onSessionEnd() {
  hitTestSource?.cancel();
  hitTestSource = null;
  reticle.visible = false;
  ui.exitAr.hidden = true;
  ui.startAr.hidden = false;
  ui.replace.hidden = true;
  showPreview();
}

// Stop a tap on the overlay buttons from also counting as an AR tap.
$('overlay').addEventListener('beforexrselect', (e) => {
  if (e.target.closest('.btn')) e.preventDefault();
});

// --- On-screen preview, used before AR and on browsers without WebXR --------
function showPreview() {
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.visible = true;
  frameCamera();
  setHint('');
  resetToSleep();
}

let dragging = false;
let dragDistance = 0;
let lastX = 0;
const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', (e) => { dragging = true; dragDistance = 0; lastX = e.clientX; });
canvas.addEventListener('pointermove', (e) => {
  if (!dragging || renderer.xr.isPresenting) return;
  const dx = e.clientX - lastX;
  lastX = e.clientX;
  dragDistance += Math.abs(dx);
  root.rotation.y += dx * 0.01;
});
canvas.addEventListener('pointerup', () => {
  dragging = false;
  if (!renderer.xr.isPresenting && dragDistance < 6) wake();
});

addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  frameCamera();
  renderer.setSize(innerWidth, innerHeight);
});

// --- Frame loop -------------------------------------------------------------
const clock = new THREE.Clock();
renderer.setAnimationLoop((_, frame) => {
  const dt = clock.getDelta();
  if (object1) updateTransition(dt);
  mixers.forEach((m) => m.update(dt));
  updateFlash();
  if (frame && hitTestSource) {
    const hits = placed ? [] : frame.getHitTestResults(hitTestSource);
    reticle.visible = hits.length > 0;
    if (hits.length) {
      reticle.matrix.fromArray(hits[0].getPose(renderer.xr.getReferenceSpace()).transform.matrix);
    }
  }
  renderer.render(scene, camera);
});

// --- Boot -------------------------------------------------------------------
ui.startAr.addEventListener('click', startAr);
ui.exitAr.addEventListener('click', () => renderer.xr.getSession()?.end());
ui.replace.addEventListener('click', () => setPlaced(false));
// Apple's viewer can't show the page's button, so it's ready when they close AR.
ui.iosAr.addEventListener('click', () => { ui.website.hidden = false; });
// Fired by Apple's AR viewer when the banner's button is tapped.
ui.iosAr.addEventListener('message', (e) => {
  if (e.data === '_apple_ar_quicklook_button_tapped') location.href = ui.website.href;
});

async function boot() {
  try {
    const [env, toy, cube] = await Promise.all([
      new RGBELoader().loadAsync('./assets/env.hdr'),
      loadModel('./models/toy.glb'),
      loadModel('./models/cube.glb'),
    ]);
    env.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = env;
    object1 = cube;
    object2 = toy;
  } catch (err) {
    setHint(`Could not load the models: ${err.message}`);
    return;
  }

  const hasWebXR = navigator.xr && await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
  // iPadOS reports itself as a Mac, so check touch points as well.
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  setHint('');
  if (hasWebXR) {
    ui.startAr.hidden = false;
  } else if (isIOS) {
    // Apple's viewer needs the banner's address in full, and it can't time the
    // banner, so it shows as soon as AR opens.
    const banner = new URL('banner.html', location.href).href;
    ui.iosAr.href += `#custom=${banner}&customHeight=large`;
    ui.iosAr.hidden = false;
  } else {
    setHint('AR isn\'t available in this browser');
  }
  updatePrompt();
}

boot();
