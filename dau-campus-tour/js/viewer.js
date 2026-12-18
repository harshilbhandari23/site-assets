// Core 360° viewer: renderer, panorama spheres, hotspot meshes, look controls, picking.
import * as THREE from 'three';
import { photoUp } from './level.js';
import { images } from './store.js';

export const HOTSPOT_DIST = 10;
const PANO_RADIUS = 100;
const DEG = Math.PI / 180;

export function dirFromYawPitch(yaw, pitch, r = 1) {
  const y = yaw * DEG, p = pitch * DEG;
  return new THREE.Vector3(Math.sin(y) * Math.cos(p) * r, Math.sin(p) * r, -Math.cos(y) * Math.cos(p) * r);
}
export function yawPitchFromDir(v) {
  const n = v.clone().normalize();
  let yaw = Math.atan2(n.x, -n.z) / DEG;
  const pitch = Math.asin(THREE.MathUtils.clamp(n.y, -1, 1)) / DEG;
  return { yaw: +yaw.toFixed(2), pitch: +pitch.toFixed(2) };
}

// ---------- canvas helpers (shared with the VR UI) ----------
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function glassFill(ctx, x, y, w, h, r, { tint = 'rgba(255,255,255,0.16)', strong = false } = {}) {
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = strong ? 'rgba(18,22,34,0.62)' : 'rgba(18,22,34,0.42)';
  ctx.fill();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(255,255,255,0.30)');
  g.addColorStop(0.45, tint);
  g.addColorStop(1, 'rgba(255,255,255,0.04)');
  ctx.fillStyle = g;
  ctx.fill();
  // specular rim
  const rim = ctx.createLinearGradient(x, y, x + w, y + h);
  rim.addColorStop(0, 'rgba(255,255,255,0.85)');
  rim.addColorStop(0.5, 'rgba(255,255,255,0.15)');
  rim.addColorStop(1, 'rgba(255,255,255,0.55)');
  ctx.lineWidth = Math.max(2, h * 0.025);
  ctx.strokeStyle = rim;
  ctx.stroke();
  ctx.restore();
}

function makeLabelTexture(text, { size = 44 } = {}) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = `600 ${size}px "SF Pro Display", "Inter", system-ui, sans-serif`;
  const w = Math.ceil(ctx.measureText(text).width) + size * 1.6;
  const h = Math.ceil(size * 2);
  c.width = w; c.height = h;
  glassFill(ctx, 2, 2, w - 4, h - 4, (h - 4) / 2);
  ctx.font = `600 ${size}px "SF Pro Display", "Inter", system-ui, sans-serif`;
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 6;
  ctx.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { texture: t, aspect: w / h };
}

function makeInfoTexture() {
  const s = 256, c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.2, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(120,200,255,0.55)');
  g.addColorStop(1, 'rgba(120,200,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.3, 0, Math.PI * 2);
  const f = ctx.createLinearGradient(0, s * 0.2, 0, s * 0.8);
  f.addColorStop(0, 'rgba(255,255,255,0.55)'); f.addColorStop(1, 'rgba(255,255,255,0.15)');
  ctx.fillStyle = 'rgba(15,20,35,0.45)'; ctx.fill();
  ctx.fillStyle = f; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'italic 700 96px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('i', s / 2, s / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function arrowShape() {
  const s = new THREE.Shape();
  s.moveTo(0, 0.62);
  s.lineTo(0.55, 0.02);
  s.lineTo(0.3, 0.02);
  s.lineTo(0.3, -0.5);
  s.lineTo(-0.3, -0.5);
  s.lineTo(-0.3, 0.02);
  s.lineTo(-0.55, 0.02);
  s.closePath();
  return s;
}

// Direction arrows sit in a ring on the ground around the viewer (Street View style):
// RING_R metres out, RING_H metres below eye level, each one pointing toward its spot.
// On screens the ring sits a little higher so it stays above the bottom controls; in VR it lies on the floor.
export const RING_R = 3.1;
let ringH = 1.0;
export function setRingHeight(h) { ringH = h; }
export function ringPos(yaw) {
  return new THREE.Vector3(Math.sin(yaw * DEG) * RING_R, -ringH, -Math.cos(yaw * DEG) * RING_R);
}

// Lay the arrow disc flat on the ground, pointing away from the viewer along its yaw.
export function orientPlate(plate, hs) {
  plate.rotation.order = 'YXZ';
  plate.rotation.set(-Math.PI / 2 + 0.18, -hs.yaw * DEG, 0);
}

// ---------- placeholder panorama ----------
function placeholderCanvas(scene, maxW) {
  const W = Math.min(4096, maxW), H = W / 2;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, H / 2);
  sky.addColorStop(0, '#0d1b3d'); sky.addColorStop(0.6, '#3b6fb6'); sky.addColorStop(1, '#a9d1f2');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H / 2);
  const ground = ctx.createLinearGradient(0, H / 2, 0, H);
  ground.addColorStop(0, '#6f8f5a'); ground.addColorStop(1, '#1f3020');
  ctx.fillStyle = ground; ctx.fillRect(0, H / 2, W, H / 2);
  // ground grid gives a sense of depth
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2;
  for (let i = 1; i < 12; i++) { const y = H / 2 + (H / 2) * Math.pow(i / 12, 1.6); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  for (let i = 0; i < 36; i++) { const x = (i / 36) * W; ctx.beginPath(); ctx.moveTo(x, H / 2); ctx.lineTo(x, H); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(0, H / 2 - 1, W, 2);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const font = (wt, px) => `${wt} ${px}px "SF Pro Display", "Inter", system-ui, sans-serif`;
  const dirs = [['FRONT', 0], ['RIGHT', 90], ['BACK', 180], ['LEFT', -90]];
  for (const [label, yaw] of dirs) {
    const x = ((0.5 + yaw / 360) % 1 + 1) % 1 * W;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = font(700, Math.min(H * 0.06, (W / 4.6) / Math.max(8, (scene.name.length + 4) * 0.55)));
    ctx.fillText(scene.code ? `${scene.code} · ${scene.name}` : scene.name, x, H * 0.36);
    ctx.font = font(500, H * 0.02);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText('360° photo not added yet', x, H * 0.42);
    ctx.fillText('Upload it in Edit mode', x, H * 0.45);
    ctx.font = font(600, H * 0.022);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText(label, x, H * 0.54);
  }
  return c;
}

async function blobToCanvas(blob, maxW) {
  // Decode directly at the size we need so a phone never holds a full 8K bitmap in memory.
  const decode = async (w) => {
    try { return await createImageBitmap(blob, { resizeWidth: w, resizeQuality: 'high' }); }
    catch (e) { return createImageBitmap(blob); }          // browsers without resize options
  };
  const probe = await createImageBitmap(blob).catch(() => null);
  if (!probe) throw new Error('unreadable image');
  const ratio = probe.width / probe.height, srcW = probe.width;
  probe.close && probe.close();
  const flat = Math.abs(ratio - 2) >= 0.15;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  if (!flat) {
    // real 360° equirectangular photo
    const W = Math.min(maxW, srcW);
    const bmp = await decode(W);
    c.width = W; c.height = Math.round(W / 2);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close && bmp.close();
  } else {
    // ordinary flat photo: show it straight ahead on a blurred surround instead of stretching it
    const bmp = await decode(Math.min(srcW, 2400));
    const hfov = 100, vfov = 2 * Math.atan(Math.tan((hfov / 2) * Math.PI / 180) / ratio) * 180 / Math.PI;
    const W = Math.min(maxW, Math.max(2048, Math.round(bmp.width * 360 / hfov)));
    const H = Math.round(W / 2);
    c.width = W; c.height = H;
    ctx.filter = 'blur(40px) brightness(0.45) saturate(1.2)';
    ctx.drawImage(bmp, -W * 0.05, -H * 0.05, W * 1.1, H * 1.1);
    ctx.filter = 'none';
    ctx.fillStyle = 'rgba(5,8,15,0.25)';
    ctx.fillRect(0, 0, W, H);
    const w = W * hfov / 360, h = H * vfov / 180;
    ctx.drawImage(bmp, (W - w) / 2, (H - h) / 2, w, h);
    bmp.close && bmp.close();
  }
  return c;
}

// ---------- Viewer ----------
export class Viewer {
  constructor(container, handlers = {}) {
    this.container = container;
    this.h = handlers;
    this.editMode = false;
    this.yaw = 0; this.pitch = 0; this.fov = 75;
    this.vel = { yaw: 0, pitch: 0 };
    this.gyro = { on: false, has: false, devYaw: 0, devPitch: 0, offYaw: 0, offPitch: 0 };
    this._onOrient = (e) => this._handleOrientation(e);
    this.hotspotObjs = [];
    this.hover = null;
    this.textureCache = new Map();

    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.setSize(container.clientWidth, container.clientHeight);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.xr.enabled = true;
    r.xr.setReferenceSpaceType('local');
    container.appendChild(r.domElement);
    // Phones: 4K panoramas (8K = 33 megapixels, past iOS canvas limits and a few hundred MB per photo).
    // Headsets and computers keep the full 8K.
    const headset = /OculusBrowser|Quest|Pico|VR/i.test(navigator.userAgent);
    this.lowMem = !headset && window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 900;
    this.maxTex = Math.min(this.lowMem ? 4096 : 8192, r.capabilities.maxTextureSize);
    this.cacheMax = this.lowMem ? 2 : 4;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05070d);
    this.camera = new THREE.PerspectiveCamera(this.fov, container.clientWidth / container.clientHeight, 0.05, 1000);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    const geo = new THREE.SphereGeometry(PANO_RADIUS, 96, 64);
    geo.scale(-1, 1, 1);
    this.panos = [0, 1].map(() => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 1, depthWrite: false }));
      this.orientPano(m);           // texture centre faces yaw 0 (forward, -Z), horizon levelled
      m.renderOrder = -10;
      m.visible = false;
      this.scene.add(m);
      return m;
    });
    this.active = 0;

    this.hotspotRoot = new THREE.Group();
    this.scene.add(this.hotspotRoot);

    this.raycaster = new THREE.Raycaster();
    this.infoTex = makeInfoTexture();
    this.arrowGeo = new THREE.ShapeGeometry(arrowShape());
    this.clock = new THREE.Clock();

    this._bindControls();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    this.applyLayout();
    r.setAnimationLoop((t, frame) => this._tick(t, frame));
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.applyLayout();
  }

  // Tall phone screens: widen the view a little and lift the arrow ring so the arrows
  // stay clear of the bottom controls. Desktop/landscape keep the standard values.
  applyLayout() {
    if (this.renderer.xr.isPresenting) return;
    const portrait = this.container.clientWidth < this.container.clientHeight * 0.8;
    if (portrait !== this._portrait) {
      this._portrait = portrait;
      setRingHeight(portrait ? 0.62 : 1.0);
      if (this.hotspotObjs.length) this.setHotspots(this.hotspotObjs.map((o) => o.userData.hs));
      if (portrait && this.fov < 88) { this.fov = 88; this._applyCamera(); }
    }
  }

  // ---------- textures ----------
  async textureFor(scene) {
    const key = scene.id + '|' + (scene.imageVersion || 0);
    if (this.textureCache.has(key)) return this.textureCache.get(key);
    let canvas = null;
    const blob = await images.get(scene.id);
    if (blob) {
      try { canvas = await blobToCanvas(blob, this.maxTex); } catch (e) { console.warn('bad stored image', e); }
    }
    if (!canvas && scene.image) {
      try {
        const res = await fetch(scene.image);
        if (res.ok && (res.headers.get('content-type') || '').startsWith('image')) canvas = await blobToCanvas(await res.blob(), this.maxTex);
      } catch (e) { /* missing file → placeholder */ }
    }
    const isPlaceholder = !canvas;
    if (!canvas) canvas = placeholderCanvas(scene, this.maxTex);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    if (this.lowMem) { tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; }   // saves a third of the memory
    else tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.userData.placeholder = isPlaceholder;
    this.textureCache.set(key, tex);
    this._trimCache(tex);
    return tex;
  }

  // keep the cache small (panoramas are big) but never throw away a texture that is on screen
  _trimCache(keep) {
    const inUse = new Set([keep, ...this.panos.map((p) => p.material.map)]);
    for (const [k, t] of this.textureCache) {
      if (this.textureCache.size <= this.cacheMax) break;
      if (inUse.has(t)) continue;
      this.textureCache.delete(k); t.dispose();
    }
  }

  invalidate(sceneId) {
    for (const [k, t] of this.textureCache) if (k.startsWith(sceneId + '|')) { this.textureCache.delete(k); t.dispose(); }
  }

  prefetch(scene) { if (!this.lowMem) this.textureFor(scene).catch(() => {}); }

  // Places a photo sphere: level it first (the camera leaned a little), then apply the VR re-centring turn.
  orientPano(mesh) {
    const Y = new THREE.Vector3(0, 1, 0), up = mesh.userData.up;
    const q = new THREE.Quaternion().setFromAxisAngle(Y, -Math.PI / 2);
    if (up) q.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(up[0], 1, -up[1]).normalize(), Y));
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(Y, this.panoOffset || 0));
    mesh.quaternion.copy(q);
  }

  setPanoOffset(a) {
    this.panoOffset = a;
    for (const m of this.panos) this.orientPano(m);
  }

  // Crossfade into a new scene. towardYaw = direction of the arrow that was clicked (for a "walk" zoom).
  async show(scene, { view, towardYaw = null } = {}) {
    const tex = await this.textureFor(scene);
    this.h.onLoadDone?.();                    // photo is ready: the loading card can go, the cross-fade is not loading
    const next = this.panos[1 - this.active], prev = this.panos[this.active];
    next.material.map = tex; next.material.needsUpdate = true;
    next.userData.up = photoUp(scene.image); this.orientPano(next);
    next.material.opacity = 0; next.visible = true;
    next.renderOrder = -9; prev.renderOrder = -10;
    this.active = 1 - this.active;
    this.setHotspots(scene.hotspots || []);
    this.hotspotRoot.visible = false;

    const inXR = this.renderer.xr.isPresenting;
    const startFov = this.fov;
    if (towardYaw !== null && !inXR) {
      // short "walk" zoom toward the arrow, then reset view
      await this._animate(260, (k) => { this.fov = startFov - 18 * k; this._applyCamera(); });
    }
    if (view && !inXR) { this.yaw = view.yaw ?? 0; this.pitch = view.pitch ?? 0; this.fov = Math.max(view.fov ?? 75, this._portrait ? 88 : 0); }
    else if (!inXR) this.fov = startFov;
    this.vel.yaw = this.vel.pitch = 0;
    if (this.gyro.on && this.gyro.has && !inXR) {
      this.gyro.offYaw = this.yaw - this.gyro.devYaw;
      this.pitch = this.gyro.devPitch + this.gyro.offPitch;
    }
    this._applyCamera();
    if (inXR && view && this.h.onXRRecenter) this.h.onXRRecenter(view.yaw ?? 0);

    await this._animate(450, (k) => { next.material.opacity = k; });
    prev.visible = false;
    prev.material.map = null;                // let the old photo be freed
    this._trimCache(tex);
    this.hotspotRoot.visible = true;
    return tex;
  }

  _animate(ms, fn) {
    // rAF-driven, with a timer guard so transitions finish even if the tab/pane is hidden
    return new Promise((resolve) => {
      const t0 = performance.now();
      let done = false;
      const finish = () => { if (done) return; done = true; fn(1); resolve(); };
      const step = () => {
        if (done) return;
        const k = Math.min(1, (performance.now() - t0) / ms);
        if (k >= 1) return finish();
        fn(k * k * (3 - 2 * k));
        requestAnimationFrame(step);
      };
      setTimeout(finish, ms + 120);
      step();
    });
  }

  // ---------- hotspots ----------
  setHotspots(list) {
    for (const o of this.hotspotObjs) {
      this.hotspotRoot.remove(o);
      o.traverse((n) => { if (n.material) { n.material.map && n.material.map !== this.infoTex && n.material.map.dispose(); n.material.dispose(); } });
    }
    this.hotspotObjs = [];
    for (const hs of list) this.hotspotObjs.push(this._buildHotspot(hs));
    this.selected = null;
  }

  refreshHotspot(hs) {
    const i = this.hotspotObjs.findIndex((o) => o.userData.hs === hs);
    if (i < 0) return;
    const old = this.hotspotObjs[i];
    this.hotspotRoot.remove(old);
    const neu = this._buildHotspot(hs);
    this.hotspotObjs[i] = neu;
    if (this.selected === old) this.select(neu);
  }

  _buildHotspot(hs) {
    const holder = new THREE.Group();
    holder.userData.hs = hs;
    const pos = hs.type === 'nav' ? ringPos(hs.yaw) : dirFromYawPitch(hs.yaw, hs.pitch, HOTSPOT_DIST);
    holder.position.copy(pos);

    if (hs.type === 'nav') {
      const plate = new THREE.Group();
      orientPlate(plate, hs);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0x0f1626, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthTest: false }));
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.04, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false }));
      const glow = new THREE.Mesh(new THREE.RingGeometry(1.04, 1.35, 64), new THREE.MeshBasicMaterial({ color: 0x8fd3ff, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthTest: false }));
      const arrow = new THREE.Mesh(this.arrowGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false }));
      arrow.rotation.z = -(hs.rotation || 0) * DEG;
      arrow.position.z = 0.01;
      for (const m of [disc, ring, glow, arrow]) { m.renderOrder = 5; plate.add(m); }
      plate.scale.setScalar(0.34);
      holder.add(plate);
      holder.userData.plate = plate;
      holder.userData.hit = disc;
      holder.userData.glow = glow;
      const label = this.h.labelFor ? this.h.labelFor(hs) : (hs.label || hs.target || '');
      if (label) {
        const { texture, aspect } = makeLabelTexture(label);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
        sp.scale.set(0.21 * aspect, 0.21, 1);
        sp.position.set(0, 0.45, 0);
        sp.renderOrder = 6;
        holder.add(sp);
        holder.userData.label = sp;
      }
    } else {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.infoTex, transparent: true, depthTest: false }));
      sp.scale.set(1.3, 1.3, 1);
      sp.renderOrder = 6;
      holder.add(sp);
      holder.userData.hit = sp;
      if (hs.title) {
        const { texture, aspect } = makeLabelTexture(hs.title, { size: 36 });
        const lbl = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, opacity: 0 }));
        lbl.scale.set(0.45 * aspect, 0.45, 1);
        lbl.position.set(0, -0.95, 0);
        lbl.renderOrder = 6;
        holder.add(lbl);
        holder.userData.label = lbl;
        holder.userData.hoverLabel = true;
      }
    }
    holder.userData.hit.userData.holder = holder;
    this.hotspotRoot.add(holder);
    return holder;
  }

  select(holder) {
    this.selected = holder;
  }

  hitTargets() { return this.hotspotObjs.map((o) => o.userData.hit); }

  pickHotspot(raycaster) {
    raycaster.camera = this.camera;
    const hits = raycaster.intersectObjects(this.hitTargets(), false);
    return hits.length ? hits[0].object.userData.holder : null;
  }

  _rayFromEvent(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster;
  }

  yawPitchAtEvent(e) {
    return yawPitchFromDir(this._rayFromEvent(e).ray.direction);
  }

  // ---------- desktop / touch look controls ----------
  _bindControls() {
    const el = this.renderer.domElement;
    el.style.touchAction = 'none';
    const pointers = new Map();
    let down = null, dragHs = null, pinch0 = null;

    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: this.fov };
        down = null; return;
      }
      down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, lx: e.clientX, ly: e.clientY };
      this.vel.yaw = this.vel.pitch = 0;
      if (this.editMode) {
        const h = this.pickHotspot(this._rayFromEvent(e));
        if (h) { dragHs = h; this.h.onHotspotSelect?.(h.userData.hs); }
      }
    });

    el.addEventListener('pointermove', (e) => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch0 && pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        this.fov = THREE.MathUtils.clamp(pinch0.fov * (pinch0.d / d), 30, 100);
        this._applyCamera();
        return;
      }
      if (!down) { this._hoverAt(e); return; }
      const dx = e.clientX - down.lx, dy = e.clientY - down.ly;
      down.lx = e.clientX; down.ly = e.clientY;
      down.moved += Math.abs(dx) + Math.abs(dy);
      if (dragHs && down.moved > 3) {
        const yp = this.yawPitchAtEvent(e);
        const dhs = dragHs.userData.hs;
        dhs.yaw = yp.yaw;
        if (dhs.type === 'nav') dragHs.position.copy(ringPos(yp.yaw)); // arrows stay on the ground ring
        else { dhs.pitch = yp.pitch; dragHs.position.copy(dirFromYawPitch(yp.yaw, yp.pitch, HOTSPOT_DIST)); }
        if (dragHs.userData.plate) orientPlate(dragHs.userData.plate, dragHs.userData.hs);
        this.h.onHotspotMoved?.(dragHs.userData.hs, false);
        return;
      }
      const k = this.fov / this.container.clientHeight;
      this.yaw -= dx * k; this.pitch += dy * k;
      this.vel.yaw = -dx * k; this.vel.pitch = dy * k;
      this._applyCamera();
      if (this.gyro.on && this.gyro.has) {
        this.gyro.offYaw = this.yaw - this.gyro.devYaw; this.gyro.offPitch = this.pitch - this.gyro.devPitch;
        this.vel.yaw = this.vel.pitch = 0;
      }
    });

    const end = (e) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch0 = null;
      if (!down) return;
      const wasClick = down.moved < 6 && performance.now() - down.t < 600;
      if (dragHs && !wasClick) this.h.onHotspotMoved?.(dragHs.userData.hs, true);
      if (wasClick) {
        this.vel.yaw = this.vel.pitch = 0;
        const h = this.pickHotspot(this._rayFromEvent(e));
        if (h) this.h.onHotspotClick?.(h.userData.hs, e);
        else this.h.onPanoClick?.(this.yawPitchAtEvent(e), e);
      }
      down = null; dragHs = null;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', () => this._setHover(null));

    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.fov = THREE.MathUtils.clamp(this.fov + e.deltaY * 0.04, 30, 100);
      this._applyCamera();
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (e.target.closest('input, textarea, select')) return;
      const step = 4;
      if (e.key === 'ArrowLeft') this.yaw -= step;
      else if (e.key === 'ArrowRight') this.yaw += step;
      else if (e.key === 'ArrowUp') this.pitch += step;
      else if (e.key === 'ArrowDown') this.pitch -= step;
      else return;
      this._applyCamera();
    });
  }

  _hoverAt(e) {
    const h = this.pickHotspot(this._rayFromEvent(e));
    this._setHover(h, e);
  }

  _setHover(h, e) {
    if (this.hover !== h) {
      this.hover = h;
      this.renderer.domElement.style.cursor = h ? 'pointer' : (this.editMode ? 'crosshair' : 'grab');
    }
    this.h.onHover?.(h ? h.userData.hs : null, e);
  }

  setHoverFromXR(h) { this.hover = h; }

  setEditMode(on) {
    this.editMode = on;
    this.renderer.domElement.style.cursor = on ? 'crosshair' : 'grab';
  }

  // ---------- motion look-around (phone gyroscope) ----------
  setGyro(on) {
    const g = this.gyro;
    window.removeEventListener('deviceorientation', this._onOrient);
    g.on = !!on; g.has = false;
    if (on) window.addEventListener('deviceorientation', this._onOrient);
    this.vel.yaw = this.vel.pitch = 0;
  }

  _handleOrientation(e) {
    if (!this.gyro.on || this.renderer.xr.isPresenting || e.alpha == null || e.beta == null || e.gamma == null) return;
    const r = Math.PI / 180, a = e.alpha * r, b = e.beta * r, c = e.gamma * r;
    // direction the back of the phone points at, in earth coordinates (east, north, up)
    const east = -(Math.cos(a) * Math.sin(c) + Math.sin(a) * Math.sin(b) * Math.cos(c));
    const north = -(Math.sin(a) * Math.sin(c) - Math.cos(a) * Math.sin(b) * Math.cos(c));
    const up = -(Math.cos(b) * Math.cos(c));
    const yaw = Math.atan2(east, north) / r;                 // clockwise, like the tour's yaw
    const pitch = Math.asin(THREE.MathUtils.clamp(up, -1, 1)) / r;
    const g = this.gyro;
    if (!g.has) {
      g.has = true; g.devYaw = yaw; g.devPitch = pitch;
      g.offYaw = this.yaw - yaw;                             // keep facing the same way as when switched on
      g.offPitch = 0;                                        // pitch follows the real tilt of the phone
    } else {
      const d = ((yaw - g.devYaw + 540) % 360) - 180;        // shortest turn, lightly smoothed
      g.devYaw += d * 0.45; g.devPitch += (pitch - g.devPitch) * 0.45;
    }
    this.yaw = g.devYaw + g.offYaw; this.pitch = g.devPitch + g.offPitch;
    this._applyCamera();
  }

  lookAt(yaw, pitch) { this.yaw = yaw; this.pitch = pitch; this._applyCamera(); }

  _applyCamera() {
    this.pitch = THREE.MathUtils.clamp(this.pitch, -85, 85);
    this.yaw = ((this.yaw + 180) % 360 + 360) % 360 - 180;
    if (!this.renderer.xr.isPresenting) {
      this.camera.rotation.set(this.pitch * DEG, -this.yaw * DEG, 0);
      if (this.camera.fov !== this.fov) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
    }
    this.h.onViewChange?.(this.yaw, this.pitch, this.fov);
  }

  _tick(t, frame) {
    const dt = Math.min(0.05, this.clock.getDelta());
    if (!this.renderer.xr.isPresenting && (Math.abs(this.vel.yaw) > 0.001 || Math.abs(this.vel.pitch) > 0.001)) {
      this.yaw += this.vel.yaw; this.pitch += this.vel.pitch;
      this.vel.yaw *= 0.9; this.vel.pitch *= 0.9;
      this._applyCamera();
    }
    const time = t / 1000;
    for (const o of this.hotspotObjs) {
      const hovered = o === this.hover, sel = o === this.selected;
      const target = hovered ? 1.18 : 1;
      const s = o.scale.x + (target - o.scale.x) * Math.min(1, dt * 12);
      o.scale.setScalar(s);
      if (o.userData.glow) o.userData.glow.material.opacity = (sel ? 0.55 : 0.14) + 0.1 * Math.sin(time * 3) + (hovered ? 0.25 : 0);
      if (o.userData.plate) o.userData.plate.position.y = 0.03 + Math.sin(time * 2 + o.id) * 0.02;
      if (o.userData.hoverLabel) {
        const m = o.userData.label.material;
        m.opacity += ((hovered || sel || this.editMode ? 1 : 0) - m.opacity) * Math.min(1, dt * 10);
      }
      if (sel && o.userData.hs.type === 'info') o.children[0].material.rotation = Math.sin(time * 4) * 0.05;
    }
    this.h.onFrame?.(dt, frame);
    this.renderer.render(this.scene, this.camera);
  }
}
