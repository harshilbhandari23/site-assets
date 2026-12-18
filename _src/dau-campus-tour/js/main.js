// App shell: scene navigation (Home / Back / Maps), map overlay, info cards, glue for editor + VR.
import { Viewer } from './viewer.js';
import { loadTour, saveTour } from './store.js';
import { escapeHtml } from './util.js';
import { Editor } from './editor.js';
import { XRMode } from './xr.js';

const HERE_ONLY = new Set(['lab-junction', 'lab-fork', 'parking-road', 'lt-path', 'lawn-path', 'signpost-fork']);
const $ = (s) => document.querySelector(s);

class App {
  constructor() {
    this.history = [];
    this.current = null;
    this.listeners = new Set();
  }

  async init() {
    this.tour = await loadTour();
    this.viewer = new Viewer($('#stage'), {
      onHotspotClick: (hs) => this.activateHotspot(hs),
      onPanoClick: (yp) => this.editor?.onPanoClick(yp),
      onHotspotSelect: (hs) => this.editor?.selectHotspot(hs),
      onHotspotMoved: (hs, done) => this.editor?.onHotspotMoved(hs, done),
      onHover: (hs, e) => this.showTooltip(hs, e),
      onFrame: (dt, frame) => this.xr?.update(dt, frame),
      onXRRecenter: (yaw) => this.xr?.recenter(yaw),
      onViewChange: (yaw) => this.updateHeading(yaw),
      onLoadDone: () => this.endLoading(),
      labelFor: (hs) => (hs.hideLabel ? '' : hs.label || this.scene(hs.target)?.name || 'Unlinked'),
    });
    this.editor = new Editor(this);
    this.xr = new XRMode(this);
    this.bindChrome();
    this.bindMap();
    this.bindMini();

    // Always begin the tour at the home scene (Main Gate), even if the address has another scene in it.
    const start = this.tour.homeScene;
    await this.go(start, { push: false });
    $('#loader').classList.add('done');
    this.hideWelcome();
    this.initGyro();
    this.initOffline();
    // Editor has no on-screen button: press E, or open the tour with ?edit in the address.
    if (new URLSearchParams(location.search).has('edit')) this.editor.toggle(true);
    setTimeout(() => $('#hint').classList.add('gone'), 6000);
    window.addEventListener('hashchange', () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (id && id !== this.current?.id && this.tour.scenes[id]) this.go(id);
    });
  }

  get scenes() { return Object.values(this.tour.scenes); }
  scene(id) { return this.tour.scenes[id]; }

  onChange(fn) { this.listeners.add(fn); }
  emit() { for (const fn of this.listeners) fn(); }

  save() {
    clearTimeout(this._saveT);
    this._saveT = setTimeout(() => { if (!saveTour(this.tour)) this.toast('Could not save — browser storage is full or blocked'); }, 250);
  }

  // ---------- navigation ----------
  async go(id, { push = true, via = null } = {}) {
    const sc = this.scene(id);
    if (!sc || this._busy) return;
    this._busy = true;
    try {
      if (push && this.current && this.current.id !== id) this.history.push(this.current.id);
      if (this.history.length > 50) this.history.shift();
      this.current = sc;
      this.updateChrome();
      const view = via?.arrival ?? sc.initialView;
      this.beginLoading(sc);
      let tex;
      try { tex = await this.viewer.show(sc, { view, towardYaw: via ? via.yaw : null }); }
      finally { this.endLoading(); }
      sc._placeholder = !!tex.userData.placeholder;
      history.replaceState(null, '', '#' + encodeURIComponent(id));
      // warm up the neighbours so the next step is instant
      let n = 0; // computers: warm up the nearest few neighbours only
      for (const h of sc.hotspots) if (h.type === 'nav' && this.scene(h.target) && n++ < 2) this.viewer.prefetch(this.scene(h.target));
      this.emit();
    } finally {
      this._busy = false;
    }
  }

  // ---------- loading indicator: a spinning icon that appears only if a photo takes more than a moment ----------
  beginLoading(sc) {
    this._loadingId = sc.id;
    clearTimeout(this._loadT);
    this._loadT = setTimeout(() => { $('#loader').classList.remove('done'); this.xr?.setLoading(true); }, 160);   // no flash for instant loads
  }

  // Welcome screen: stays at least ~2.8 s (or until tapped), then fades into the tour.
  hideWelcome() {
    const w = $('#welcome');
    if (!w || w.classList.contains('done')) return;
    clearTimeout(this._welcomeT);
    this._welcomeT = setTimeout(() => w.classList.add('done'), Math.max(0, 2800 - performance.now()));
    w.onclick = () => w.classList.add('done');
  }

  endLoading() {
    clearTimeout(this._loadT);
    this._loadingId = null;
    $('#loader').classList.add('done');
    this.xr?.setLoading(false);
  }

  goHome() { if (this.current?.id !== this.tour.homeScene) this.go(this.tour.homeScene); }

  goBack() {
    while (this.history.length) {
      const id = this.history.pop();
      if (this.scene(id)) return this.go(id, { push: false });
    }
    this.toast('You are at the start of your tour');
  }

  activateHotspot(hs) {
    if (this.editor.active) { this.editor.selectHotspot(hs); return; }
    if (hs.type === 'nav') {
      if (!this.scene(hs.target)) return this.toast('This arrow is not linked to a scene yet');
      this.go(hs.target, { via: hs });
    } else this.showInfo(hs);
  }

  // ---------- chrome ----------
  bindChrome() {
    $('#navHome').onclick = () => this.goHome();
    $('#navBack').onclick = () => this.goBack();
    $('#navMap').onclick = () => {
      // phones: the small mini map is hidden until Maps is tapped (its expand button opens the full list)
      if (this.isPhone() && !this.xr.presenting) this.popMini(!$('#minimap').classList.contains('shown'));
      else this.openMap();
    };
    for (const scrim of document.querySelectorAll('.scrim')) {
      scrim.addEventListener('click', (e) => {
        if (e.target === scrim || e.target.closest('[data-close]')) this.closeOverlays();
      });
    }
    window.addEventListener('keydown', (e) => {
      if (e.target.closest('input, textarea, select')) return;
      if (e.key === 'Escape') this.closeOverlays();
      else if (e.key === 'm' || e.key === 'M') this.openMap();
      else if (e.key === 'h' || e.key === 'H') this.goHome();
      else if (e.key === 'Backspace') this.goBack();
      else if (e.key === 'e' || e.key === 'E') this.editor.toggle();
    });

    // liquid highlight that follows the pointer across the nav bar
    const blob = $('#navBlob'), bar = $('#navbar');
    const moveBlob = (btn) => {
      blob.style.transform = `translateX(${btn.offsetLeft - 7}px)`;
      blob.style.width = btn.offsetWidth + 'px';
    };
    for (const b of bar.querySelectorAll('.nav-btn')) {
      b.addEventListener('pointerenter', () => moveBlob(b));
      b.addEventListener('focus', () => { moveBlob(b); blob.classList.add('show'); });
      b.addEventListener('blur', () => blob.classList.remove('show'));
    }
  }

  // ---------- offline use ----------
  // The service worker keeps the app files for every visitor. The ~180 MB of photos are only saved
  // on headsets and installed apps (not on ordinary phone browsers, to spare mobile data).
  initOffline() {
    if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || location.hostname === 'localhost')) return;
    const headset = /OculusBrowser|Quest|Pico/i.test(navigator.userAgent);
    const installed = window.matchMedia('(display-mode: standalone)').matches || document.referrer.startsWith('android-app://');
    const saveMode = headset || installed || new URLSearchParams(location.search).has('offline');
    navigator.serviceWorker.addEventListener('message', (e) => {
      const m = e.data || {};
      if (m.type === 'offline-start') this.toast('Saving the tour for offline use…', 3500);
      else if (m.type === 'offline-ready' && m.fresh) this.toast('Ready to use offline', 4000);
      else if (m.type === 'offline-partial') this.toast(`Saved ${m.done} of ${m.total} places. Open with internet once more to finish`, 5000);
    });
    navigator.serviceWorker.register('/sw.js').then(async () => {
      if (!saveMode) return;
      try { await navigator.storage?.persist?.(); } catch (e) {}              // ask the browser not to evict the saved tour
      const reg = await navigator.serviceWorker.ready;
      setTimeout(() => {                                                      // let the first photo finish loading first
        const first = this.current?.id;
        const ids = [first, ...this.scenes.map((x) => x.id).filter((id) => id !== first)];
        const urls = ids.map((id) => this.scene(id)?.image).filter(Boolean).map((u) => new URL(u, location.href).pathname);
        (reg.active || navigator.serviceWorker.controller)?.postMessage({ type: 'cache-panos', urls });
      }, 4000);
    }).catch(() => {});
  }

  // ---------- look around by moving the phone (automatic) ----------
  initGyro() {
    if (/OculusBrowser|Quest|Pico/i.test(navigator.userAgent)) return;          // headsets use VR mode, not phone motion
    if (!('DeviceOrientationEvent' in window) || !window.matchMedia('(pointer: coarse)').matches) return;
    const DOE = window.DeviceOrientationEvent;
    if (typeof DOE.requestPermission === 'function') {
      // iPhone / iPad only allow motion access after a tap: ask on the first tap anywhere
      this.toast('Tap the screen once, allow motion access, then move your phone around to look', 6500, true);
      const ask = async () => {
        document.removeEventListener('click', ask, true); document.removeEventListener('touchend', ask, true);
        try { if ((await DOE.requestPermission()) !== 'granted') return this.toast('Drag to look around', 3000); }
        catch (e) { return; }
        this.startGyro();
      };
      document.addEventListener('click', ask, true);
      document.addEventListener('touchend', ask, true);
    } else {
      this.startGyro();                                   // Android: no permission needed
    }
  }

  startGyro() {
    const v = this.viewer;
    v.setGyro(true);
    clearTimeout(this._gyroT);
    this._gyroT = setTimeout(() => {
      if (!v.gyro.has) { v.setGyro(false); this.toast('Drag to look around', 3000); }   // no sensor data
    }, 3500);
    const wait = setInterval(() => {
      if (v.gyro.has) { clearInterval(wait); this.toast('Move your phone to look around', 5500, true); }
    }, 200);
    setTimeout(() => clearInterval(wait), 4000);
  }

  updateChrome() {
    const sc = this.current;
    $('#sceneName').textContent = sc.name;
    $('#sceneCode').textContent = sc.code || (sc.id === this.tour.homeScene ? '⌂' : '•'); // only real map letters, so no clash with A-U
    $('#tourTitle').textContent = this.tour.title;
    document.title = `${sc.name} · ${this.tour.title}`;
    $('#navBack').disabled = this.history.length === 0;
    this.updateDirections();
    this.renderMini();
  }

  // Google Maps navigation to the current spot (opens the Maps app on phones).
  updateDirections() {
    const btn = $('#btnDirections'), g = this.current?.geo;
    btn.hidden = !g;
    if (!g) return;
    btn.href = `https://www.google.com/maps/dir/?api=1&destination=${g.lat},${g.lng}`;
    btn.title = `Open Google Maps directions to ${this.current.name}`;
  }

  // ---------- mini map ----------
  bindMini() {
    $('#miniImg').src = this.tour.map.image;
    $('#miniExpand').onclick = () => { this.popMini(false); this.openMap(); };
    // phones: tapping anywhere outside the little map (and not on Maps) hides it again
    document.addEventListener('pointerdown', (e) => {
      if ($('#minimap').classList.contains('shown') && !e.target.closest('#minimap, #navMap')) this.popMini(false);
    }, true);
    const mini = $('#minimap');
    const setCollapsed = (c) => {
      mini.classList.toggle('collapsed', c);
      $('#miniToggle').title = c ? 'Show mini map' : 'Hide mini map';
      try { localStorage.setItem('mini-collapsed', c ? '1' : ''); } catch (e) {}
    };
    $('#miniToggle').onclick = () => {
      if (this.isPhone()) return this.popMini(false);                      // phones: chevron hides the mini map
      setCollapsed(!mini.classList.contains('collapsed'));
    };
    // tapping the name bar of the collapsed map opens it
    mini.querySelector('.mini-head').addEventListener('click', (e) => {
      if (!e.target.closest('button') && mini.classList.contains('collapsed')) setCollapsed(false);
    });
    // phones keep the mini map hidden until Maps is tapped (see navMap); other screens remember the last choice
    let stored = '';
    try { stored = localStorage.getItem('mini-collapsed'); } catch (e) {}
    const startCollapsed = this.isPhone() ? false : !!stored;
    mini.classList.toggle('collapsed', startCollapsed);
    $('#miniToggle').title = startCollapsed ? 'Show mini map' : 'Hide mini map';
    $('#miniInner').addEventListener('click', (e) => {
      if (e.target.closest('.mini-pin')) return;
      if (!this.isPhone()) this.openMap();                                 // phones: pins and buttons only, no pop-up
    });
  }

  isPhone() { return window.matchMedia('(max-width: 600px)').matches; }

  // Phones: the small mini map shows only after Maps is tapped (same size and place as on bigger screens).
  popMini(on) {
    const m = $('#minimap');
    if (on) m.classList.remove('collapsed');
    m.classList.toggle('shown', !!on);
  }

  // Path spots: their pin (and cone) shows on the maps only while you are standing there.
  hereOnly(sc) { return HERE_ONLY.has(sc.id) && sc.id !== this.current?.id; }

  renderMini() {
    if (!this.current) return;
    $('#miniHere').textContent = this.current.name;
    const pins = $('#miniPins');
    pins.innerHTML = '';
    for (const sc of this.scenes) {
      if (!sc.mapPos || this.hereOnly(sc)) continue;
      const b = document.createElement('button');
      if (sc.id === this.current.id) continue; // shown by the "You are here" marker
      b.className = 'mini-pin';
      b.style.left = sc.mapPos.x * 100 + '%';
      b.style.top = sc.mapPos.y * 100 + '%';
      b.title = sc.name;
      b.dataset.code = sc.code || '';
      b.setAttribute('aria-label', 'Go to ' + sc.name);
      b.onclick = (e) => {
        e.stopPropagation();
        this.popMini(false);
        this.go(sc.id);
      };
      pins.appendChild(b);
    }
    // "You are here" marker on the current place
    const here = this.current.mapPos;
    if (here) {
      const m = document.createElement('div');
      m.className = 'mini-you';
      m.style.left = here.x * 100 + '%';
      m.style.top = here.y * 100 + '%';
      m.innerHTML = (this.current.mapHeading != null
          ? '<svg class="you-cone" viewBox="-50 -50 100 100"><defs><radialGradient id="coneGrad" cx="0" cy="0" r="50" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#2f9bff" stop-opacity=".95"/><stop offset=".7" stop-color="#5cb8ff" stop-opacity=".55"/><stop offset="1" stop-color="#8fd3ff" stop-opacity=".1"/></radialGradient></defs><path d="M0 0 L-29 -40.5 A50 50 0 0 1 29 -40.5 Z"/></svg>'
          : '')
        + '<span class="you-ring"></span>'
        + '<span class="you-dot"></span>'
        + '<span class="you-label">You are here</span>';
      if (here.x > 0.5) m.classList.add('label-left');
      pins.appendChild(m);
    }
    $('#miniHere').textContent = here || this.isPhone() ? this.current.name : this.current.name + ' (not on map)';
    this.updateHeading(this.viewer.yaw);
  }

  // Full map: only the current spot's cone shows; others appear while their pin or list row is hovered.
  coneShow(id, on) { document.querySelector(`#mapPins .map-cone[data-id="${CSS.escape(id)}"]`)?.classList.toggle('show', on); }

  // Rotate the view cone on the mini map as the user looks around.
  updateHeading(yaw) {
    if (this.current?.mapHeading == null) return;
    const rot = `rotate(${this.current.mapHeading + yaw}deg)`;
    // mini map cone and the current spot's cone on the full map both follow the view
    for (const c of document.querySelectorAll('.mini-you .you-cone, .map-cone.current svg')) c.style.transform = rot;
  }

  showTooltip(hs, e) {
    const tip = $('#tooltip');
    if (!hs || !e) { tip.hidden = true; return; }
    if (hs.type === 'nav') {
      const t = this.scene(hs.target);
      tip.innerHTML = `${escapeHtml(hs.label || t?.name || 'Unlinked arrow')}<small>${t ? 'Walk here' : 'No target yet'}</small>`;
    } else {
      tip.innerHTML = `${escapeHtml(hs.title || 'Info')}<small>Tap for details</small>`;
    }
    tip.style.left = e.clientX + 'px';
    tip.style.top = e.clientY + 'px';
    tip.hidden = false;
  }

  showInfo(hs) {
    if (this.xr.presenting) return this.xr.showInfo(hs);
    $('#infoTitle').textContent = hs.title || 'Info';
    $('#infoText').textContent = hs.text || '';
    const img = $('#infoImg');
    img.hidden = !hs.image;
    if (hs.image) img.src = hs.image;
    $('#infoScrim').hidden = false;
  }

  closeOverlays() {
    this.popMini(false);
    $('#infoScrim').hidden = true;
    if (!$('#mapScrim').hidden) this.closeMap();
  }

  toast(msg, ms = 2400, icon360 = false) {
    const t = $('#toast');
    t.classList.toggle('with-icon', icon360);
    if (icon360) {                                           // 360° rotation icon + text (phone-motion instructions)
      t.innerHTML = '<svg class="icon360" viewBox="-4 -4 108 108" aria-hidden="true"><g transform="rotate(-14 50 50)"><path d="M89.8 56.5A46 13 0 1 1 93.2 45.5" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/><polygon points="95.6,47.4 85.5,45.9 91.6,37.9" fill="currentColor"/></g><g transform="rotate(76 50 50)"><path d="M89.8 56.5A46 13 0 1 1 93.2 45.5" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/><polygon points="95.6,47.4 85.5,45.9 91.6,37.9" fill="currentColor"/></g></svg><span></span>';
      t.lastChild.textContent = msg;
    } else t.textContent = msg;
    t.hidden = false;
    t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => (t.hidden = true), ms);
    this.xr?.toast(msg);
  }

  // ---------- map ----------
  bindMap() {
    $('#mapImg').src = this.tour.map.image;
    $('#mapSearch').addEventListener('input', () => this.renderMap());
    $('#mapInner').addEventListener('click', (e) => {
      if (!this.placingPinFor && !this.aimingFor) return;
      if (e.target.closest('.pin')) return;
      const r = $('#mapImg').getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      if (this.aimingFor) return this.aimAt(x, y);
      const sc = this.scene(this.placingPinFor);
      sc.mapPos = { x: +x.toFixed(4), y: +y.toFixed(4) };
      this.save();
      this.toast(`Pin placed for ${sc.name}`);
      this.placingPinFor = null;
      this.renderMap();
      this.emit();
    });
  }

  // Calibrate which way the panorama faces on the map: the user clicks the spot they are looking at.
  aimAt(x, y) {
    const sc = this.scene(this.aimingFor);
    const r = $('#mapImg').getBoundingClientRect();
    const dx = (x - sc.mapPos.x) * r.width, dy = (y - sc.mapPos.y) * r.height;
    if (Math.hypot(dx, dy) < 6) return this.toast('Click a spot a little further away from the pin');
    const bearing = Math.atan2(dx, -dy) * 180 / Math.PI; // 0 = map up, clockwise
    sc.mapHeading = +((((bearing - this.viewer.yaw) % 360) + 540) % 360 - 180).toFixed(1);
    this.save();
    this.aimingFor = null;
    this.closeMap();
    this.renderMini();
    this.emit();
    this.toast(`Map direction set for ${sc.name}`);
  }

  openMap({ placePinFor = null, aimFor = null } = {}) {
    if (this.xr.presenting) return this.xr.toggleMap(true);
    if (aimFor && !this.scene(aimFor)?.mapPos) return this.toast('Place this scene on the map first');
    this.placingPinFor = placePinFor;
    this.aimingFor = aimFor;
    $('#mapScrim').hidden = false;
    $('#mapSearch').value = '';
    this.renderMap();
    if (!placePinFor && !aimFor) setTimeout(() => $('#mapSearch').focus({ preventScroll: true }), 50);
  }

  closeMap() {
    $('#mapScrim').hidden = true;
    this.placingPinFor = null;
    this.aimingFor = null;
  }

  sortedScenes() {
    return this.scenes.slice().sort((a, b) => {
      const ka = a.id === this.tour.homeScene ? '' : (a.code || 'zz' + a.name);
      const kb = b.id === this.tour.homeScene ? '' : (b.code || 'zz' + b.name);
      return ka.localeCompare(kb);
    });
  }

  renderMap() {
    const q = $('#mapSearch').value.trim().toLowerCase();
    const pins = $('#mapPins'), list = $('#placeList');
    pins.innerHTML = ''; list.innerHTML = '';
    const frame = $('#mapFrame');
    frame.classList.toggle('placing', !!(this.placingPinFor || this.aimingFor));
    const banner = $('#mapEditBanner');
    banner.hidden = !(this.placingPinFor || this.aimingFor);
    if (this.placingPinFor) banner.innerHTML = `Edit mode: click the map to place the pin for <b>${escapeHtml(this.scene(this.placingPinFor).name)}</b>`;
    if (this.aimingFor) banner.innerHTML = `Click the spot on the map that is <b>straight ahead in your current view</b> of ${escapeHtml(this.scene(this.aimingFor).name)}`;

    // view-field cone for every spot that has a map direction (drawn first so pins stay on top)
    for (const sc of this.scenes) {
      if (!sc.mapPos || sc.mapHeading == null || this.hereOnly(sc)) continue;
      const yaw = sc.id === this.current?.id ? this.viewer.yaw : (sc.initialView?.yaw || 0);
      const c = document.createElement('div');
      c.dataset.id = sc.id;
      c.className = 'map-cone' + (sc.id === this.current?.id ? ' current' : '');
      c.style.left = sc.mapPos.x * 100 + '%';
      c.style.top = sc.mapPos.y * 100 + '%';
      c.innerHTML = '<svg viewBox="-50 -50 100 100"><defs><radialGradient id="mapConeGrad" cx="0" cy="0" r="50" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#2f9bff" stop-opacity=".95"/><stop offset=".7" stop-color="#5cb8ff" stop-opacity=".55"/><stop offset="1" stop-color="#8fd3ff" stop-opacity=".1"/></radialGradient></defs><path d="M0 0 L-29 -40.5 A50 50 0 0 1 29 -40.5 Z"/></svg>';
      c.firstChild.style.transform = `rotate(${sc.mapHeading + yaw}deg)`;
      pins.appendChild(c);
    }

    for (const sc of this.sortedScenes()) {
      const match = !q || sc.name.toLowerCase().includes(q) || (sc.code || '').toLowerCase() === q;
      const isCur = sc.id === this.current?.id;
      if (sc.mapPos && !this.hereOnly(sc)) {
        const p = document.createElement('button');
        p.className = 'pin' + (sc.code ? '' : ' dot') + (isCur ? ' current' : '') + (q && match ? ' hl' : '') + (sc._placeholder === true ? ' no-img' : '');
        p.style.left = sc.mapPos.x * 100 + '%';
        p.style.top = sc.mapPos.y * 100 + '%';
        p.style.opacity = q && !match ? 0.25 : '';
        const edge = sc.mapPos.x < 0.15 ? ' to-right' : sc.mapPos.x > 0.85 ? ' to-left' : '';
        p.innerHTML = `${escapeHtml(sc.code || '')}<span class="pin-label${edge}">${escapeHtml(sc.name)}</span>`;
        p.onclick = (e) => {
          e.stopPropagation();
          if (this.aimingFor) { if (sc.id !== this.aimingFor) this.aimAt(sc.mapPos.x, sc.mapPos.y); return; }
          if (this.placingPinFor) return;
          this.closeMap(); this.go(sc.id);
        };
        p.onpointerenter = () => { list.querySelector(`[data-id="${CSS.escape(sc.id)}"]`)?.classList.add('hl'); this.coneShow(sc.id, true); };
        p.onpointerleave = () => { list.querySelector(`[data-id="${CSS.escape(sc.id)}"]`)?.classList.remove('hl'); this.coneShow(sc.id, false); };
        pins.appendChild(p);
      }
      if (!match) continue;
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.dataset.id = sc.id;
      if (isCur) b.classList.add('current');
      b.innerHTML = `<span class="code">${escapeHtml(sc.code || (sc.id === this.tour.homeScene ? '⌂' : '•'))}</span><span>${escapeHtml(sc.name)}<small>${isCur ? 'You are here' : (sc.mapPos ? '' : 'Not on map')}</small></span>`;
      b.onclick = () => { this.closeMap(); this.go(sc.id); };
      b.onpointerenter = () => { this.coneShow(sc.id, true); [...pins.children].find((p) => p.textContent.endsWith(sc.name))?.classList.add('hl'); };
      b.onpointerleave = () => { this.coneShow(sc.id, false); [...pins.children].forEach((p) => !q && p.classList.remove('hl')); };
      li.appendChild(b);
      list.appendChild(li);
    }
  }
}

const app = new App();
window.tourApp = app; // handy for debugging in the console
app.init().catch((e) => {
  console.error(e);
  $('#welcome')?.classList.add('done'); $('#loaderText').hidden = false; $('#loaderText').classList.add('glass'); $('#loaderText').textContent = 'Could not start the tour: ' + e.message;
});
