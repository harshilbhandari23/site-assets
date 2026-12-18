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
  // Room above for a page swinging over the top.
  const distance = Math.max(0.2 / tanHalf, 0.135 / (tanHalf * camera.aspect));
  camera.position.set(0, 0.17, distance);
  camera.lookAt(0, 0.155, 0);
  camera.updateProjectionMatrix();
}
frameCamera();

// The photo-lit environment alone is dim, so this lifts it and lights the front.
scene.environmentIntensity = 1.15;
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8378, 0.75));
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
  const grad = g.createRadialGradient(0, 0, 30, 0, 0, 128);
  grad.addColorStop(0, 'rgba(0,0,0,.4)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(-128, -128, 256, 256);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.14),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.0005;
  return mesh;
}
root.add(makeShadow());

const reticle = new THREE.Mesh(
  new THREE.RingGeometry(0.05, 0.065, 40).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xffffff })
);
reticle.matrixAutoUpdate = false;
reticle.visible = false;
scene.add(reticle);

// --- Turning pages ------------------------------------------------------------
// The sheets loop on the rod like a real ring binding, so a tap always flips one.
// `order` runs from the sheet nearest a viewer in front to the one nearest a viewer behind.
const hinges = [];
let order = [];
const turning = new Map();   // Sheet index -> { time, direction, from, to, depth }, while it turns.
const CLEAR_OF_STACK = 0.3;  // Fraction of a turn by which a sheet is up off the stack.
const SHEET_CLEARANCE = 0.0001;

// Where a sheet rests for its place in the order: a slight fan, each just behind the last.
function restAngle(place) {
  return THREE.MathUtils.degToRad(-1.5 + 5 * place / (hinges.length - 1));
}
function restDepth(place, sheet) {
  const wanted = (hinges.length - 1 - place) * 0.00005;
  const builtIn = (hinges.length - 1 - sheet) * 0.00004;  // page_gap in tools/build_calendar.py.
  return wanted - builtIn;
}

function placeAll() {
  order.forEach((sheet, place) => {
    hinges[sheet].rotation.set(restAngle(place), 0, 0);
    hinges[sheet].position.z = restDepth(place, sheet);
  });
}

// Which side of the calendar the viewer is on, in the 3D view or in AR.
function viewerIsBehind() {
  const eye = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera;
  const position = new THREE.Vector3().setFromMatrixPosition(eye.matrixWorld);
  return root.worldToLocal(position).z < 0;
}

// The sheet nearest the viewer goes up and over the rod to the far side.
function tapPage() {
  if (!flip) return;
  const behind = viewerIsBehind();
  const sheet = behind ? order[order.length - 1] : order[0];
  if (turning.has(sheet)) return;
  if (behind) order = [sheet, ...order.slice(0, -1)];
  else order = [...order.slice(1), sheet];
  turning.set(sheet, {
    time: 0,
    direction: behind ? -1 : 1,   // +1 lifts toward a viewer in front, -1 toward one behind.
    from: hinges[sheet].rotation.x,
    to: restAngle(behind ? 0 : order.length - 1),
    // It stays on the viewer's side of the stack until it has lifted clear.
    depth: hinges[sheet].position.z + (behind ? -SHEET_CLEARANCE : SHEET_CLEARANCE),
  });
  setHint('');
}

// --- The paper surface. Its motion comes from tools/simulate_paper.py -------------
let flip = null;              // { fps, frames, segments, length, points }.
const HALF_WIDTH = 0.067, TOP = 0.003;   // Page width and top margin from tools/build_calendar.py.
const CORNER_DELAY = 0.07;    // Seconds one side of the sheet trails the other, so it lifts corner-first.
const sheets = [];            // For each sheet: its front and back surfaces.

// The punched holes, also from tools/build_calendar.py.
const LOOPS = 16, LOOP_PITCH = 0.0081, HOLE_W = 0.0038, HOLE_TOP = 0.0063, HOLE_BOTTOM = 0.0096;
const ROWS_BELOW = 24;

// Columns land on the hole edges and rows on their top and bottom, so a hole is simply a
// grid cell with no faces. Every surface shares this layout.
const GRID = (() => {
  const xs = [-HALF_WIDTH];
  for (let n = 0; n < LOOPS; n++) {
    const x = (n - (LOOPS - 1) / 2) * LOOP_PITCH;
    xs.push(x - HOLE_W / 2, x + HOLE_W / 2);
  }
  xs.push(HALF_WIDTH);
  const rows = [TOP, HOLE_TOP, HOLE_BOTTOM];
  return { xs, rows };
})();

function makeSurface(mesh, isBack, length) {
  const z = mesh.geometry.attributes.position.getZ(0);
  const { xs } = GRID;
  const rows = [...GRID.rows];
  for (let r = 1; r <= ROWS_BELOW; r++) rows.push(HOLE_BOTTOM + (length - HOLE_BOTTOM) * r / ROWS_BELOW);
  const width = xs.length;
  const count = width * rows.length;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3).fill(1);
  const uvs = new Float32Array(count * 2);
  const index = [];
  rows.forEach((along, r) => {
    xs.forEach((x, c) => {
      const i = r * width + c;
      const u = (x + HALF_WIDTH) / (2 * HALF_WIDTH);
      uvs[i * 2] = isBack ? 1 - u : u;
      uvs[i * 2 + 1] = (along - TOP) / (length - TOP);
      if (r < rows.length - 1 && c < width - 1 && !(r === 1 && c % 2 === 1)) {
        const a = i, b = i + 1, d = i + width, e = d + 1;
        if (isBack) index.push(a, b, d, b, e, d);
        else index.push(a, d, b, b, d, e);
      }
    });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  mesh.geometry = geometry;
  // Unlit keeps the paper white and the artwork in its print colours. The colours
  // shade it along the curve, as lighting would.
  mesh.material = new THREE.MeshBasicMaterial({ map: mesh.material.map, toneMapped: false, vertexColors: true });
  mesh.frustumCulled = false;  // The surface moves far outside its original bounds.
  return { mesh, z, isBack, rows };
}

// Writes a surface's shape at a moment in the turn. Time 0 is flat and hanging.
function shapeSurface(surface, time, direction) {
  const { points, fps, frames, segments, length } = flip;
  const position = surface.mesh.geometry.attributes.position;
  const color = surface.mesh.geometry.attributes.color;
  const segment = length / segments;
  const { xs } = GRID;
  // Lit from the viewer's side and above, normalised so a hanging sheet is unshaded.
  const lightF = surface.isBack ? -0.6 : 0.6;
  xs.forEach((x, c) => {
    const across = (x + HALF_WIDTH) / (2 * HALF_WIDTH);
    const side = direction > 0 ? across : 1 - across;
    const held = time === 0 ? 0 : Math.max(0, time - CORNER_DELAY * (1 - side));
    const at = Math.min(held * fps, frames - 1);
    const f0 = Math.floor(at), f1 = Math.min(f0 + 1, frames - 1), ft = at - f0;
    surface.rows.forEach((along, r) => {
      const k = Math.min(Math.floor(along / segment), segments - 1);
      const kt = along / segment - k;
      const a0 = points[f0][k], b0 = points[f0][k + 1], a1 = points[f1][k], b1 = points[f1][k + 1];
      const startF = a0[0] + (a1[0] - a0[0]) * ft, startU = a0[1] + (a1[1] - a0[1]) * ft;
      const endF = b0[0] + (b1[0] - b0[0]) * ft, endU = b0[1] + (b1[1] - b0[1]) * ft;
      const fwd = (startF + (endF - startF) * kt) * direction;
      const up = startU + (endU - startU) * kt;
      const i = r * xs.length + c;
      position.setXYZ(i, x, up, surface.z + fwd);
      // The face's direction from the slope of this stretch of paper.
      const dF = (endF - startF) * direction / segment, dU = (endU - startU) / segment;
      const faceSign = surface.isBack ? -1 : 1;
      const light = (-dU * faceSign * lightF + dF * faceSign * 0.8) / 0.6;
      const shade = Math.min(1, 0.72 + 0.28 * Math.max(0, light));
      color.setXYZ(i, shade, shade, shade);
    });
  });
  position.needsUpdate = true;
  color.needsUpdate = true;
}

function shapeSheet(sheet, time, direction) {
  shapeSurface(sheets[sheet].front, time, direction);
  shapeSurface(sheets[sheet].back, time, direction);
}

function updatePages(dt) {
  if (!flip) return;
  const settle = Math.min(dt * 2.5, 1);   // The stack closes up slowly, so it doesn't twitch.
  const seconds = (flip.frames - 1) / flip.fps;
  order.forEach((sheet, place) => {
    const hinge = hinges[sheet];
    const turn = turning.get(sheet);
    if (!turn) {
      hinge.position.z += (restDepth(place, sheet) - hinge.position.z) * settle;
      hinge.rotation.x += (restAngle(place) - hinge.rotation.x) * settle;
      return;
    }
    turn.time = Math.min(turn.time + dt, seconds + CORNER_DELAY);
    const t = Math.min(turn.time / seconds, 1);
    const lifted = Math.max(0, (t - CLEAR_OF_STACK) / (1 - CLEAR_OF_STACK));
    hinge.rotation.x = turn.from + (turn.to - turn.from) * lifted * lifted * (3 - 2 * lifted);
    hinge.position.z = t < CLEAR_OF_STACK ? turn.depth : restDepth(place, sheet);
    if (turn.time >= seconds + CORNER_DELAY) {
      shapeSheet(sheet, 0, 1);
      hinge.rotation.x = turn.to;
      turning.delete(sheet);
    } else {
      shapeSheet(sheet, turn.time, turn.direction);
    }
  });
}

// --- AR session -------------------------------------------------------------
let hitTestSource = null;
let placed = false;

function setPlaced(value) {
  placed = value;
  root.visible = value;
  ui.replace.hidden = !value;
  setHint(value ? 'Tap to turn the page' : 'Point at a table or the floor, then tap to place');
}

function onSelect() {
  if (placed) { tapPage(); return; }
  if (!reticle.visible) return;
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
  setHint('Tap to turn the page from either side, drag to rotate');
}

// Stop a tap on the overlay buttons from also counting as an AR tap.
$('overlay').addEventListener('beforexrselect', (e) => {
  if (e.target.closest('.btn')) e.preventDefault();
});

// --- On-screen view: tap to turn, drag to rotate --------------------------------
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
  if (!renderer.xr.isPresenting && hinges.length && dragDistance < 6) tapPage();
});

addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  frameCamera();
  renderer.setSize(innerWidth, innerHeight);
});

// --- Frame loop -------------------------------------------------------------
const clock = new THREE.Clock();
renderer.setAnimationLoop((_, frame) => {
  updatePages(clock.getDelta());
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
    const [env, gltf, motion] = await Promise.all([
      new RGBELoader().loadAsync('./assets/env.hdr'),
      new GLTFLoader().loadAsync('./models/calendar.glb'),
      fetch('./assets/paper_flip.json').then((r) => r.json()),
    ]);
    env.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = env;
    gltf.scene.traverse((o) => {
      if (/^Hinge\d+$/.test(o.name)) hinges.push(o);
      if (o.isMesh && o.material.map) o.material.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
      // The binding's white coating stays bright, as it does in the photo.
      if (o.isMesh && o.material.name === 'wire') {
        o.material.emissive.set(0xffffff);
        o.material.emissiveIntensity = 0.4;
      }
    });
    hinges.sort((a, b) => a.name.localeCompare(b.name));
    flip = motion;
    hinges.forEach((hinge, i) => {
      const part = (prefix) => hinge.children.find((c) => c.name.startsWith(prefix));
      sheets[i] = { front: makeSurface(part('Front_'), false, motion.length), back: makeSurface(part('Back_'), true, motion.length) };
      shapeSheet(i, 0, 1);
    });
    order = hinges.map((_, i) => i);
    placeAll();
    root.add(gltf.scene);
  } catch (err) {
    setHint(`Could not load the model: ${err.message}`);
    return;
  }

  const hasWebXR = navigator.xr && await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
  // iPadOS reports itself as a Mac, so check touch points as well.
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  setHint('Tap to turn the page from either side, drag to rotate');
  if (hasWebXR) ui.startAr.hidden = false;
  else if (isIOS) ui.iosAr.hidden = false;
}
boot();
