import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

const $ = (id) => document.getElementById(id);
const ui = { hint: $('hint'), startAr: $('startAr'), iosAr: $('iosAr'), replace: $('replace'), exitAr: $('exitAr') };
const setHint = (text) => { ui.hint.textContent = text; };

// --- Renderer and scene -----------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.xr.enabled = true;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.01, 50);

// Frames the on-screen view. Also restores it after AR, which moves this camera.
function frameCamera() {
  camera.aspect = innerWidth / innerHeight;
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const distance = Math.max(0.18 / tanHalf, 0.2 / (tanHalf * camera.aspect));
  camera.position.set(0, 0.17, distance);
  camera.lookAt(0, 0.13, 0);
  camera.updateProjectionMatrix();
}
frameCamera();

// The photo-lit environment alone is dim, so this lifts it and lights the front.
scene.environmentIntensity = 1.15;
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8378, 0.55));
const keyLight = new THREE.DirectionalLight(0xffffff, 0.85);
keyLight.position.set(0.2, 0.5, 1);
scene.add(keyLight);

// `root` is what gets placed in the room.
const root = new THREE.Group();
scene.add(root);

function makeShadow() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.translate(128, 64); g.scale(1, 0.5);
  const grad = g.createRadialGradient(0, 0, 40, 0, 0, 128);
  grad.addColorStop(0, 'rgba(0,0,0,.4)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(-128, -128, 256, 256);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.0005;
  return mesh;
}
root.add(makeShadow());

const reticle = new THREE.Mesh(
  new THREE.RingGeometry(0.07, 0.09, 40).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xffffff })
);
reticle.matrixAutoUpdate = false;
reticle.visible = false;
scene.add(reticle);

// --- AR session -------------------------------------------------------------
let hitTestSource = null;
let placed = false;

function setPlaced(value) {
  placed = value;
  root.visible = value;
  ui.replace.hidden = !value;
  setHint(value ? '' : 'Point at a table or the floor, then tap to place');
}

function onSelect() {
  if (placed || !reticle.visible) return;
  root.position.setFromMatrixPosition(reticle.matrix);
  // Turn to face the viewer, keeping it upright.
  const camPos = new THREE.Vector3().setFromMatrixPosition(renderer.xr.getCamera().matrixWorld);
  root.rotation.set(0, Math.atan2(camPos.x - root.position.x, camPos.z - root.position.z), 0);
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
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.visible = true;
  frameCamera();
  setHint('Drag to rotate');
}

// Stop a tap on the overlay buttons from also counting as an AR tap.
$('overlay').addEventListener('beforexrselect', (e) => {
  if (e.target.closest('.btn')) e.preventDefault();
});

// --- On-screen view: drag to rotate -------------------------------------------
let dragging = false;
let lastX = 0;
const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; });
canvas.addEventListener('pointermove', (e) => {
  if (!dragging || renderer.xr.isPresenting) return;
  root.rotation.y += (e.clientX - lastX) * 0.01;
  lastX = e.clientX;
});
addEventListener('pointerup', () => { dragging = false; });

addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  frameCamera();
  renderer.setSize(innerWidth, innerHeight);
});

// --- Frame loop -------------------------------------------------------------
renderer.setAnimationLoop((_, frame) => {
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

async function boot() {
  try {
    const [env, gltf] = await Promise.all([
      new RGBELoader().loadAsync('./assets/env.hdr'),
      new GLTFLoader().loadAsync('./models/memento.glb'),
    ]);
    env.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = env;
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      // Sharper engraving at an angle, and the glass drawn last.
      if (o.material.map) o.material.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
      if (o.material.transparent) o.renderOrder = 1;
    });
    root.add(gltf.scene);
  } catch (err) {
    setHint(`Could not load the model: ${err.message}`);
    return;
  }

  const hasWebXR = navigator.xr && await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
  // iPadOS reports itself as a Mac, so check touch points as well.
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (hasWebXR) {
    ui.startAr.hidden = false;
    setHint('Drag to rotate');
  } else if (isIOS) {
    ui.iosAr.hidden = false;
    setHint('Drag to rotate');
  } else {
    setHint("Drag to rotate. AR isn't available in this browser.");
  }
}
boot();
