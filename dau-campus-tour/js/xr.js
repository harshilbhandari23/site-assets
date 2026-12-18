// Meta Quest 3 / WebXR mode: immersive-vr session, controller + hand rays,
// and floating liquid-glass panels for the nav bar (Home · Back · Maps), map and info cards.
import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';
import { glassFill, roundRect, setRingHeight } from './viewer.js';

const $ = (s) => document.querySelector(s);
const FONT = '"Inter", "SF Pro Display", system-ui, sans-serif';
const ICONS = {
  home: ['M3.5 11 12 4l8.5 7', 'M5.5 9.5V20h4.5v-5.5h4V20h4.5V9.5'],
  back: ['M10 5 3 12l7 7', 'M3.5 12H21'],
  map: ['M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z', 'M9 4v13.5M15 6.5V20'],
  exit: ['M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3', 'M10 8l-4 4 4 4', 'M6 12h10'],
};

function drawIcon(ctx, name, x, y, size, color = '#fff') {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color; ctx.lineWidth = 1.9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const d of ICONS[name]) ctx.stroke(new Path2D(d));
  ctx.restore();
}

function wrap(ctx, text, maxW) {
  const lines = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const w of para.split(' ')) {
      const t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    lines.push(line);
  }
  return lines;
}

// A flat canvas-textured panel that knows its clickable regions.
class Panel {
  constructor(w, h, px = 1200) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = px; this.canvas.height = Math.round(px * h / w);
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false }));
    this.mesh.renderOrder = 20;
    this.mesh.userData.panel = this;
    this.regions = [];
    this.hover = null;
  }
  get W() { return this.canvas.width; }
  get H() { return this.canvas.height; }
  begin() { this.ctx.clearRect(0, 0, this.W, this.H); this.regions = []; }
  end() { this.tex.needsUpdate = true; }
  region(id, x, y, w, h, data) { this.regions.push({ id, x, y, w, h, data }); }
  hit(uv) {
    const x = uv.x * this.W, y = (1 - uv.y) * this.H;
    let best = null, bd = Infinity;
    for (const r of this.regions) {
      if (r.w < 0) { // circular region (map pin): w = -radius
        const d = Math.hypot(x - r.x, y - r.y);
        if (d < -r.w && d < bd) { bd = d; best = r; }
      } else if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    return best;
  }
  set visible(v) { this.mesh.visible = v; }
  get visible() { return this.mesh.visible; }
}

function button(ctx, x, y, w, h, { label, icon, hover, active, small }) {
  ctx.save();
  roundRect(ctx, x, y, w, h, h / 2);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  if (hover || active) { g.addColorStop(0, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0.14)'); }
  else { g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(255,255,255,0.02)'); }
  ctx.fillStyle = g; ctx.fill();
  if (hover) { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3; ctx.stroke(); }
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (icon && label && !small) {
    drawIcon(ctx, icon, x + w / 2, y + h * 0.38, h * 0.36);
    ctx.font = `600 ${h * 0.2}px ${FONT}`;
    ctx.fillText(label, x + w / 2, y + h * 0.78);
  } else if (icon) {
    drawIcon(ctx, icon, x + w / 2, y + h / 2, h * 0.5);
  } else {
    ctx.font = `600 ${h * 0.42}px ${FONT}`;
    ctx.fillText(label, x + w / 2, y + h / 2 + 2);
  }
  ctx.restore();
}

export class XRMode {
  constructor(app) {
    this.app = app;
    this.presenting = false;
    this.offset = 0; // world yaw offset (radians) used to recentre scenes in VR
    this.mapImg = new Image();
    this.mapImg.src = app.tour.map.image;
    this.mapImg.onload = () => this.mapPanel && this.mapPanel.visible && this.drawMap();
    this.detect();
  }

  get viewer() { return this.app.viewer; }

  async detect() {
    const btn = $('#navVR');
    if (!('xr' in navigator)) return;
    try {
      if (await navigator.xr.isSessionSupported('immersive-vr')) {
        btn.hidden = false;
        btn.onclick = () => this.enter();
        if (/OculusBrowser|Quest/i.test(navigator.userAgent)) {
          // Meta Quest Browser: tell the visitor how to go immersive
          setTimeout(() => this.app.toast('Meta Quest: tap VR in the bar to enter immersive mode', 6500), 2500);
        }
      }
    } catch (e) { /* not supported */ }
  }

  async enter() {
    if (this.presenting) return;
    this.app.editor.toggle(false);
    this.app.closeOverlays();
    let session;
    try {
      session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking'] });
    } catch (e) {
      return this.app.toast('Could not start VR: ' + e.message);
    }
    this.build();
    const rxr = this.viewer.renderer.xr;
    try { rxr.setFramebufferScaleFactor(1.0); } catch (e) {}      // native Quest 3 resolution, no supersampling
    await rxr.setSession(session);
    try { rxr.setFoveation(0.6); } catch (e) {}                    // fixed foveated rendering keeps 8K panoramas smooth
    this.presenting = true;
    this.root.visible = true;
    setRingHeight(0.95); // arrows held up (about waist height) so the nav bar never covers them
    this.viewer.setHotspots(this.app.current.hotspots);
    session.addEventListener('end', () => this.exit());
    this.drawNav();
    this.placeUI(true);
    setTimeout(() => this.recenter(this.viewer.yaw), 50);
  }

  exit() {
    this.presenting = false;
    this.viewer._portrait = undefined;
    this.viewer.applyLayout();
    this.viewer.setHotspots(this.app.current.hotspots);
    if (this.root) this.root.visible = false;
    this.setOffset(0);
    this.viewer.camera.rotation.set(this.viewer.pitch * Math.PI / 180, -this.viewer.yaw * Math.PI / 180, 0);
    this.viewer.camera.fov = this.viewer.fov;
    this.viewer.resize();
  }

  // ---------- scene graph ----------
  build() {
    if (this.root) return;
    const scene = this.viewer.scene, r = this.viewer.renderer;
    this.root = new THREE.Group();
    scene.add(this.root);

    // UI that lazily follows the user's heading
    this.ui = new THREE.Group();
    this.root.add(this.ui);

    this.nav = new Panel(0.74, 0.17, 1100);
    this.nav.mesh.position.set(0, -0.9, -0.8);
    this.nav.mesh.rotation.x = -0.95;
    this.title = new Panel(0.74, 0.075, 1100);
    this.title.mesh.position.set(0, -0.75, -0.86);
    this.title.mesh.rotation.x = -0.8;
    this.mapPanel = new Panel(1.5, 1.08, 1600);
    this.mapPanel.mesh.position.set(0, 0.02, -1.35);
    this.mapPanel.visible = false;
    this.info = new Panel(0.85, 0.52, 1100);
    this.info.mesh.position.set(0, 0.05, -1.1);
    this.info.visible = false;
    this.toastPanel = new Panel(0.6, 0.07, 900);
    this.toastPanel.mesh.position.set(0, 0.28, -1.1);
    this.toastPanel.visible = false;
    // spinning loading ring (the page's DOM spinner is not visible inside a headset)
    this.spinner = new THREE.Group();
    const track = new THREE.Mesh(new THREE.RingGeometry(0.055, 0.075, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthTest: false, side: THREE.DoubleSide }));
    const arc = new THREE.Mesh(new THREE.RingGeometry(0.055, 0.075, 64, 1, 0, Math.PI * 1.1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide }));
    for (const m of [track, arc]) m.renderOrder = 26;
    this.spinArc = arc;
    this.spinner.add(track, arc);
    this.spinner.position.set(0, 0.02, -1.1);
    this.spinner.visible = false;
    this.ui.add(this.spinner);
    this.panels = [this.nav, this.title, this.mapPanel, this.info, this.toastPanel];
    for (const p of this.panels) this.ui.add(p.mesh);
    // always-on side map (left of the view): where you are + which way you are looking
    this.side = new Panel(0.46, 0.3827, 720);
    this.side.mesh.position.set(-0.98, 0.0, -1.25);
    this.side.mesh.rotation.y = 0.6;
    this.side.mesh.renderOrder = 19;
    this.ui.add(this.side.mesh);
    this._sideKey = '';
    this.sideOpen = true;     // floating map shown (Maps button toggles it)
    this.drag = null;         // active drag of the floating map
    this._dragEnd = 0; this._dragMoved = false;

    // controllers + hands
    const cmf = new XRControllerModelFactory();
    const hmf = new XRHandModelFactory();
    this.controllers = [];
    for (let i = 0; i < 2; i++) {
      const c = r.xr.getController(i);
      const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
      const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.8, depthTest: false }));
      line.renderOrder = 30;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }));
      dot.renderOrder = 31;
      c.add(line); c.add(dot);
      c.userData = { line, dot, hit: null };
      c.addEventListener('connected', (e) => { c.userData.source = e.data; });
      c.addEventListener('disconnected', () => { c.userData.source = null; });
      c.addEventListener('select', () => this.onSelect(c));
      c.addEventListener('selectstart', () => this.beginDrag(c));
      c.addEventListener('selectend', () => this.endDrag(c));
      this.root.add(c);

      const grip = r.xr.getControllerGrip(i);
      grip.add(cmf.createControllerModel(grip));
      this.root.add(grip);
      const hand = r.xr.getHand(i);
      hand.add(hmf.createHandModel(hand, 'mesh'));
      this.root.add(hand);
      this.controllers.push(c);
    }
    this.raycaster = new THREE.Raycaster();
    this.snapCooldown = 0;
  }

  // ---------- drawing ----------
  drawNav() {
    const p = this.nav, ctx = p.ctx; p.begin();
    glassFill(ctx, 6, 6, p.W - 12, p.H - 12, (p.H - 12) / 2, { strong: true });
    const items = [['back', 'Back'], ['home', 'Home'], ['map', 'Maps'], ['exit', 'Exit VR']];
    const pad = 22, bw = (p.W - pad * 2 - 12 * 3) / 4, bh = p.H - pad * 2;
    items.forEach(([id, label], i) => {
      const x = pad + i * (bw + 12);
      const disabled = id === 'back' && !this.app.history.length;
      button(ctx, x, pad, bw, bh, { label, icon: id, hover: p.hover === id && !disabled, active: id === 'map' && this.sideOpen && !this.mapPanel.visible });
      if (disabled) { ctx.fillStyle = 'rgba(10,14,24,0.55)'; roundRect(ctx, x, pad, bw, bh, bh / 2); ctx.fill(); }
      else p.region(id, x, pad, bw, bh);
    });
    p.end();

    const t = this.title, tc = t.ctx; t.begin();
    const sc = this.app.current;
    tc.font = `650 ${t.H * 0.42}px ${FONT}`;
    const text = (sc.code ? sc.code + '  ·  ' : '') + sc.name;
    const tw = Math.min(t.W - 20, tc.measureText(text).width + t.H * 1.2);
    glassFill(tc, (t.W - tw) / 2, 4, tw, t.H - 8, (t.H - 8) / 2, { strong: true });
    tc.fillStyle = '#fff'; tc.textAlign = 'center'; tc.textBaseline = 'middle';
    tc.fillText(text, t.W / 2, t.H / 2 + 2);
    t.end();
  }

  drawMap() {
    const p = this.mapPanel, ctx = p.ctx; p.begin();
    glassFill(ctx, 8, 8, p.W - 16, p.H - 16, 60, { strong: true });
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.font = `600 26px ${FONT}`; ctx.globalAlpha = 0.65;
    ctx.fillText('CAMPUS MAP', 60, 62);
    ctx.globalAlpha = 1; ctx.font = `700 46px ${FONT}`;
    ctx.fillText('Where to next?', 60, 108);
    button(ctx, p.W - 140, 44, 84, 84, { label: '×', hover: p.hover === 'close' });
    p.region('close', p.W - 140, 44, 84, 84);

    // map image fitted below the header
    const mx = 50, my = 160, mw = p.W - 100, mh = p.H - my - 50;
    const img = this.mapImg, ar = img.naturalWidth ? img.naturalWidth / img.naturalHeight : 1.5;
    let w = mw, h = w / ar; if (h > mh) { h = mh; w = h * ar; }
    const x0 = mx + (mw - w) / 2, y0 = my + (mh - h) / 2;
    ctx.save(); roundRect(ctx, x0, y0, w, h, 28); ctx.clip();
    if (img.complete && img.naturalWidth) ctx.drawImage(img, x0, y0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x0, y0, w, h);
    ctx.restore();

    let hoverScene = null;
    for (const sc of this.app.sortedScenes()) {
      if (!sc.mapPos || this.app.hereOnly(sc)) continue;
      const px = x0 + sc.mapPos.x * w, py = y0 + sc.mapPos.y * h;
      const cur = sc.id === this.app.current.id, hov = p.hover === 'pin:' + sc.id;
      const r = hov ? 26 : sc.code ? 21 : 13;
      ctx.beginPath(); ctx.arc(px, py, r + (cur ? 9 : 0), 0, Math.PI * 2);
      if (cur) { ctx.fillStyle = 'rgba(143,211,255,0.35)'; ctx.fill(); ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); }
      const g = ctx.createLinearGradient(0, py - r, 0, py + r);
      g.addColorStop(0, cur ? '#d6f0ff' : 'rgba(255,255,255,0.95)');
      g.addColorStop(1, cur ? '#5fb6ff' : 'rgba(210,222,240,0.85)');
      ctx.fillStyle = g; ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 10; ctx.fill(); ctx.shadowBlur = 0;
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
      if (sc.code) { ctx.fillStyle = '#0b1220'; ctx.textAlign = 'center'; ctx.font = `700 ${r * 0.95}px ${FONT}`; ctx.fillText(sc.code, px, py + 1); }
      p.region('pin', px, py, -34, 0, sc.id);
      if (hov || cur) hoverScene = hov ? { sc, px, py } : hoverScene || { sc, px, py };
    }
    if (hoverScene) {
      const { sc, px, py } = hoverScene;
      ctx.font = `600 28px ${FONT}`;
      const tw = ctx.measureText(sc.name).width + 36;
      const lx = Math.max(x0, Math.min(x0 + w - tw, px - tw / 2)), ly = py - 80;
      ctx.fillStyle = 'rgba(10,14,24,0.85)'; roundRect(ctx, lx, ly, tw, 48, 24); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(sc.name, lx + tw / 2, ly + 25);
    }
    p.end();
  }

  // Floating map in VR: same card as the web mini map (spot name + expand/hide buttons, whole campus map,
  // white pins, and the blue "You are here" marker with its view-field cone).
  drawSide(yawDeg) {
    const p = this.side, ctx = p.ctx; p.begin();
    const k = p.W / 280;                                   // web card is 280 css px wide
    const sc = this.app.current, img = this.mapImg;
    glassFill(ctx, 4, 4, p.W - 8, p.H - 8, 22 * k, { strong: true });
    const pad = 8 * k;
    // header: blue dot + spot name | expand + hide buttons
    const hy = pad + 16 * k;                               // header centre line
    ctx.beginPath(); ctx.arc(pad + 16 * k, hy, 7 * k, 0, Math.PI * 2); ctx.fillStyle = 'rgba(108,192,255,0.3)'; ctx.fill();
    ctx.beginPath(); ctx.arc(pad + 16 * k, hy, 4 * k, 0, Math.PI * 2); ctx.fillStyle = '#6cc0ff'; ctx.fill();
    const hx2 = p.W - pad - 4 * k - 14 * k, hx1 = hx2 - 30 * k;
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = `650 ${13 * k}px ${FONT}`;
    ctx.fillText(sc.name + (sc.mapPos ? '' : ' (not on map)'), pad + 28 * k, hy + 1, hx1 - 16 * k - (pad + 28 * k));
    const btn = (cx, id, path) => {
      const hov = p.hover === id;
      ctx.beginPath(); ctx.arc(cx, hy, 14 * k, 0, Math.PI * 2);
      ctx.fillStyle = hov ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.12)'; ctx.fill();
      ctx.lineWidth = 1 * k; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(cx, hy, 14 * k, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.save(); ctx.translate(cx - 7.5 * k, hy - 7.5 * k); ctx.scale(15 * k / 24, 15 * k / 24);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(new Path2D(path)); ctx.restore();
      p.region(id, cx - 18 * k, hy - 18 * k, 36 * k, 36 * k);
    };
    btn(hx1, 'expand', 'M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7');   // open the full map
    btn(hx2, 'close', 'M6 9l6 6 6-6');                                 // hide the mini map
    // map body (whole campus, like the web card)
    const bx = pad, by = pad + 38 * k, bw = p.W - 2 * pad, bh = p.H - by - pad;
    ctx.save(); roundRect(ctx, bx, by, bw, bh, 15 * k); ctx.clip();
    if (img.complete && img.naturalWidth) ctx.drawImage(img, bx, by, bw, bh);
    ctx.fillStyle = 'rgba(0,0,0,0.05)'; ctx.fillRect(bx, by, bw, bh);
    const toX = (nx) => bx + nx * bw, toY = (ny) => by + ny * bh;
    for (const o of this.app.sortedScenes()) {                         // other spots: white dots
      if (!o.mapPos || o.id === sc.id || this.app.hereOnly(o)) continue;
      const x = toX(o.mapPos.x), y = toY(o.mapPos.y), hov = p.hover === 'pin:' + o.id, r = (hov ? 9 * 1.6 : 9) / 2 * k;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 3 * k; ctx.fill(); ctx.shadowBlur = 0;
      p.region('pin', x - 11 * k, y - 11 * k, 22 * k, 22 * k, o.id);
    }
    if (sc.mapPos) {
      const x = toX(sc.mapPos.x), y = toY(sc.mapPos.y);
      if (sc.mapHeading != null) {                                      // view-field cone (turns with your head)
        ctx.save(); ctx.translate(x, y); ctx.rotate((sc.mapHeading + yawDeg) * Math.PI / 180);
        const R = 56 * k, half = Math.atan2(29, 40.5);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
        g.addColorStop(0, 'rgba(47,155,255,0.95)'); g.addColorStop(0.7, 'rgba(92,184,255,0.55)'); g.addColorStop(1, 'rgba(143,211,255,0.1)');
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, -Math.PI / 2 - half, -Math.PI / 2 + half); ctx.closePath();
        ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 3 * k; ctx.fillStyle = g; ctx.fill(); ctx.shadowBlur = 0;
        ctx.lineWidth = 1.4 * k; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.stroke(); ctx.restore();
      }
      ctx.beginPath(); ctx.arc(x, y, 16 * k, 0, Math.PI * 2); ctx.fillStyle = 'rgba(26,140,255,0.22)'; ctx.fill();   // halo
      ctx.lineWidth = 2 * k; ctx.strokeStyle = '#6cc0ff'; ctx.stroke();                                                // ring
      const dg = ctx.createRadialGradient(x - 3 * k, y - 3.5 * k, 0, x, y, 8 * k);                                     // dot
      dg.addColorStop(0, '#7cc6ff'); dg.addColorStop(0.7, '#1a8cff'); dg.addColorStop(1, '#1a8cff');
      ctx.beginPath(); ctx.arc(x, y, 8 * k, 0, Math.PI * 2); ctx.fillStyle = dg;
      ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 8 * k; ctx.fill(); ctx.shadowBlur = 0;
      ctx.lineWidth = 3 * k; ctx.strokeStyle = '#fff'; ctx.stroke();
      // "You are here" label
      ctx.font = `700 ${11 * k}px ${FONT}`;
      const lw = ctx.measureText('You are here').width + 16 * k, lh = 19 * k, left = sc.mapPos.x > 0.5;
      const lx = left ? x - 16 * k - lw : x + 16 * k, ly = y - 26 * k;
      ctx.fillStyle = 'rgba(20,110,200,0.85)'; roundRect(ctx, lx, ly, lw, lh, lh / 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('You are here', lx + lw / 2, ly + lh / 2 + 1);
    }
    ctx.restore();
    ctx.lineWidth = 1 * k; ctx.strokeStyle = 'rgba(255,255,255,0.18)'; roundRect(ctx, bx, by, bw, bh, 15 * k); ctx.stroke();   // inset rim
    p.region('body', 0, 0, p.W, p.H);
    p.end();
  }

  drawInfo(hs) {
    const p = this.info, ctx = p.ctx; p.begin();
    glassFill(ctx, 8, 8, p.W - 16, p.H - 16, 50, { strong: true });
    button(ctx, p.W - 120, 36, 76, 76, { label: '×', hover: p.hover === 'close' });
    p.region('close', p.W - 120, 36, 76, 76);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = `700 50px ${FONT}`;
    ctx.fillText(hs.title || 'Info', 56, 50, p.W - 200);
    ctx.font = `400 34px ${FONT}`; ctx.fillStyle = 'rgba(235,240,250,0.85)';
    const lines = wrap(ctx, hs.text || '', p.W - 112);
    lines.slice(0, 9).forEach((l, i) => ctx.fillText(l, 56, 140 + i * 46));
    p.end();
    this.infoHs = hs;
  }

  // ---------- public API used by the app ----------
  toggleMap(open = !this.mapPanel.visible) {
    if (!this.presenting) return;
    this.mapPanel.visible = open;
    if (open) { this.info.visible = false; this.drawMap(); this.placeUI(true); }
    this.drawNav();
  }

  showInfo(hs) {
    this.mapPanel.visible = false;
    this.drawInfo(hs);
    this.info.visible = true;
    this.placeUI(true);
    this.drawNav();
  }

  setLoading(on) {
    if (this.spinner) this.spinner.visible = !!on && this.presenting;
  }

  toast(msg) {
    if (!this.presenting) return;
    const p = this.toastPanel, ctx = p.ctx; p.begin();
    ctx.font = `600 ${p.H * 0.4}px ${FONT}`;
    const tw = Math.min(p.W - 10, ctx.measureText(msg).width + p.H);
    glassFill(ctx, (p.W - tw) / 2, 4, tw, p.H - 8, (p.H - 8) / 2, { strong: true });
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(msg, p.W / 2, p.H / 2 + 2, p.W - p.H);
    p.end();
    p.visible = true;
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => (p.visible = false), 2400);
  }

  headYaw() {
    const cam = this.viewer.renderer.xr.getCamera();
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    return Math.atan2(-d.x, -d.z); // rotation.y that faces the same way
  }

  // Rotate the panorama so `yaw` (scene degrees) is straight ahead of the user.
  recenter(yaw) {
    if (!this.presenting) return;
    const H = -this.headYaw() * 180 / Math.PI; // head yaw in tour convention
    this.setOffset((yaw - H) * Math.PI / 180);
    this.drawNav();
    if (this.mapPanel.visible) this.drawMap();
  }

  setOffset(a) {
    this.offset = a;
    this.viewer.setPanoOffset(a);
    this.viewer.hotspotRoot.rotation.y = a;
  }

  toggleSide(open) {
    if (this.mapPanel.visible) { this.toggleMap(false); this.sideOpen = true; }
    else this.sideOpen = open === undefined ? !this.sideOpen : open;
    this._sideKey = '';
    this.drawNav();
  }

  // Grab the floating map with the trigger and move it; a quick tap without moving opens the full map.
  beginDrag(c) {
    if (!this.presenting || !this.side.visible || this.drag) return;
    const hit = this.pick(c);
    if (!hit || hit.kind !== 'ui' || hit.panel !== this.side || hit.region?.id === 'close' || hit.region?.id === 'expand') return;
    this.raycaster.setFromXRController(c);
    const o = this.raycaster.ray.origin.clone(), d = this.raycaster.ray.direction.clone();
    const point = o.clone().addScaledVector(d, hit.dist);
    this.ui.updateMatrixWorld(true);
    const local = this.ui.worldToLocal(point.clone());
    this.drag = { c, dist: hit.dist, grab: this.side.mesh.position.clone().sub(local), start: local.clone(), moved: false };
    this._dragMoved = false;
  }

  endDrag(c) {
    if (!this.drag || this.drag.c !== c) return;
    this._dragMoved = this.drag.moved; this._dragEnd = performance.now();
    this.drag = null;
  }

  updateDrag() {
    const dr = this.drag; if (!dr) return;
    this.raycaster.setFromXRController(dr.c);
    const o = this.raycaster.ray.origin, d = this.raycaster.ray.direction;
    const point = o.clone().addScaledVector(d, dr.dist);
    this.ui.updateMatrixWorld(true);
    const local = this.ui.worldToLocal(point);
    if (!dr.moved && local.distanceTo(dr.start) > 0.04) dr.moved = true;
    if (!dr.moved) return;
    const pos = local.add(dr.grab);
    const dist = Math.hypot(pos.x, pos.z);                       // keep it within comfortable reach
    if (dist > 2.4) { pos.x *= 2.4 / dist; pos.z *= 2.4 / dist; }
    if (dist < 0.55) { const k = 0.55 / Math.max(dist, 0.01); pos.x *= k; pos.z *= k; }
    pos.y = Math.max(-1.1, Math.min(1.0, pos.y));
    this.side.mesh.position.copy(pos);
    this.side.mesh.rotation.y = Math.atan2(-pos.x, -pos.z);     // always face the user
  }

  placeUI(snap) {
    const cam = this.viewer.renderer.xr.getCamera();
    const pos = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
    this.ui.position.copy(pos);
    if (snap) this.ui.rotation.y = this.headYaw();
  }

  // ---------- input ----------
  pick(c) {
    this.raycaster.setFromXRController(c);
    this.raycaster.camera = this.viewer.renderer.xr.getCamera();
    const visible = [...this.panels, this.side].filter((p) => p.visible && p !== this.toastPanel && p !== this.title).map((p) => p.mesh);
    const ui = this.raycaster.intersectObjects(visible, false)[0];
    if (ui) {
      const panel = ui.object.userData.panel;
      return { kind: 'ui', panel, region: panel.hit(ui.uv), dist: ui.distance };
    }
    const h = this.viewer.pickHotspot(this.raycaster);
    if (h) return { kind: 'hs', holder: h, dist: h.position.length() };
    return null;
  }

  onSelect(c) {
    const hit = this.pick(c);
    if (!hit) return;
    if (hit.kind === 'hs') {
      this.mapPanel.visible = false; this.info.visible = false;
      return this.app.activateHotspot(hit.holder.userData.hs);
    }
    const r = hit.region; if (!r) return;
    if (hit.panel === this.side) {
      if ((this._dragMoved && performance.now() - this._dragEnd < 400) || (this.drag && this.drag.moved)) return; // a drag, not a tap
      if (r.id === 'close') { this.sideOpen = false; this.drag = null; this.drawNav(); }
      else if (r.id === 'pin') this.app.go(r.data);                    // tap a dot to jump there
      else this.toggleMap(true);                                       // expand button or the map itself: full map
      return;
    }
    if (hit.panel === this.nav) {
      if (r.id === 'home') this.app.goHome();
      else if (r.id === 'back') this.app.goBack();
      else if (r.id === 'map') this.toggleSide();
      else if (r.id === 'exit') this.viewer.renderer.xr.getSession()?.end();
    } else if (hit.panel === this.mapPanel) {
      if (r.id === 'close') this.toggleMap(false);
      else if (r.id === 'pin') { this.toggleMap(false); this.app.go(r.data); }
    } else if (hit.panel === this.info && r.id === 'close') {
      this.info.visible = false;
    }
  }

  update(dt) {
    if (!this.presenting || !this.root) return;
    if (this.spinner?.visible) this.spinArc.rotation.z -= dt * 6;
    // keep the UI with the user: follow heading once they turn away
    const cam = this.viewer.renderer.xr.getCamera();
    this.ui.position.lerp(new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), 0.2);
    const want = this.headYaw();
    let diff = Math.atan2(Math.sin(want - this.ui.rotation.y), Math.cos(want - this.ui.rotation.y));
    if (Math.abs(diff) > 0.75 && !this.mapPanel.visible && !this.info.visible) this._following = true;
    if (this._following) {
      this.ui.rotation.y += diff * Math.min(1, dt * 4);
      if (Math.abs(diff) < 0.03) this._following = false;
    }

    this.updateDrag();
    // rays + hover
    let hoverHolder = null;
    const hovers = new Map();
    for (const c of this.controllers) {
      const { line, dot } = c.userData;
      const active = !!c.userData.source;
      line.visible = dot.visible = active;
      if (!active) continue;
      const hit = this.pick(c);
      const len = hit ? hit.dist : 6;
      line.scale.z = len; dot.position.set(0, 0, -len);
      if (hit?.kind === 'hs') hoverHolder = hit.holder;
      if (hit?.kind === 'ui' && hit.region) {
        hovers.set(hit.panel, hit.region.id === 'pin' ? 'pin:' + hit.region.data : hit.region.id);
      }
      // thumbstick snap-turn (handy when seated)
      const gp = c.userData.source.gamepad;
      if (gp && gp.axes.length >= 4) {
        const x = gp.axes[2];
        this.snapCooldown -= dt;
        if (Math.abs(x) > 0.7 && this.snapCooldown <= 0) {
          this.setOffset(this.offset + (x > 0 ? -1 : 1) * Math.PI / 6);
          this.snapCooldown = 0.35;
        }
      }
    }
    this.viewer.setHoverFromXR(hoverHolder);
    for (const p of [this.nav, this.mapPanel, this.info, this.side]) {
      const h = hovers.get(p) || null;
      if (p.hover !== h) {
        p.hover = h;
        if (p === this.side) this._sideKey = '';
        else if (p === this.nav) this.drawNav();
        else if (p === this.mapPanel && p.visible) this.drawMap();
        else if (p === this.info && p.visible && this.infoHs) this.drawInfo(this.infoHs);
      }
    }
    // side map: redraw when the scene or the looking direction changes
    this.side.visible = this.sideOpen && !this.mapPanel.visible && !this.info.visible;
    if (this.side.visible) {
      const yawDeg = -this.headYaw() * 180 / Math.PI + this.offset * 180 / Math.PI;
      const k = this.app.current.id + '|' + Math.round(yawDeg / 2) + '|' + (this.mapImg.complete ? 1 : 0) + '|' + (this.side.hover || '');
      if (k !== this._sideKey) { this._sideKey = k; this.drawSide(yawDeg); }
    }
    // keep nav state (Back enabled, scene title) fresh after navigation
    const key = this.app.current.id + '|' + this.app.history.length;
    if (key !== this._navKey) { this._navKey = key; this.drawNav(); }
  }
}
