// In-browser tour editor: upload 360 images, place direction arrows + info hotspots,
// link arrows to other scenes, set start views and map pins, export/import tour.json.
import { images, clearSavedTour } from './store.js';
import { escapeHtml, download, slug, uid } from './util.js';

const $ = (s) => document.querySelector(s);
const ICON_NAV = '<svg viewBox="0 0 24 24"><path d="M12 3 5 12h4v8h6v-8h4z"/></svg>';
const ICON_INFO = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>';
const norm = (a) => ((a + 180) % 360 + 360) % 360 - 180;

export class Editor {
  constructor(app) {
    this.app = app;
    this.active = false;
    this.tool = null;
    this.sel = null;
    this.bind();
    app.onChange(() => this.active && this.renderScene());
  }

  get scene() { return this.app.current; }
  get viewer() { return this.app.viewer; }

  toggle(on = !this.active) {
    if (this.app.xr.presenting) return;
    this.active = on;
    $('#editor').hidden = !on;
    document.body.classList.toggle('editing', on);
    this.viewer.setEditMode(on);
    this.setTool(null);
    this.selectHotspot(null);
    if (on) { this.tab('scene'); this.renderScene(); }
  }

  tab(name) {
    for (const t of document.querySelectorAll('.ed-tab')) t.classList.toggle('active', t.dataset.tab === name);
    for (const p of document.querySelectorAll('.ed-pane')) p.hidden = p.dataset.pane !== name;
    if (name === 'tour') this.renderTour();
  }

  setTool(tool) {
    this.tool = this.tool === tool ? null : tool;
    for (const b of document.querySelectorAll('.btn.tool')) b.classList.toggle('active', b.dataset.tool === this.tool);
    $('#toolHelp').textContent = this.tool
      ? `Click in the panorama where the ${this.tool === 'nav' ? 'direction arrow' : 'info hotspot'} should go.`
      : 'Pick a tool, then click in the panorama to place it. Drag any hotspot to move it.';
  }

  // ---------- events from the viewer ----------
  onPanoClick({ yaw, pitch }) {
    if (!this.active) return;
    if (!this.tool) { this.selectHotspot(null); return; }
    const hs = this.tool === 'nav'
      ? { id: uid(), type: 'nav', yaw, pitch: Math.min(pitch, -5), target: '', label: '', rotation: 0 }
      : { id: uid(), type: 'info', yaw, pitch, title: 'New info point', text: '' };
    this.scene.hotspots.push(hs);
    this.viewer.setHotspots(this.scene.hotspots);
    this.setTool(null);
    this.commit();
    this.selectHotspot(hs);
    if (hs.type === 'nav') setTimeout(() => $('#hsTarget').focus(), 50);
    else setTimeout(() => $('#hsTitle').select(), 50);
  }

  onHotspotMoved(hs, done) {
    if (this.sel === hs) { $('#hsYaw').value = hs.yaw; $('#hsPitch').value = hs.pitch; }
    if (done) this.commit();
  }

  selectHotspot(hs) {
    this.sel = hs;
    const holder = hs ? this.viewer.hotspotObjs.find((o) => o.userData.hs === hs) : null;
    this.viewer.select(holder);
    if (hs && this.active) this.tab('hotspot');
    this.renderHotspot();
    this.renderHsList();
  }

  commit() { this.app.save(); }

  rebuild(hs) { this.viewer.refreshHotspot(hs); this.renderHsList(); this.commit(); }

  // ---------- bindings ----------
  bind() {
    $('#edClose').onclick = () => this.toggle(false);
    for (const t of document.querySelectorAll('.ed-tab')) t.onclick = () => this.tab(t.dataset.tab);
    for (const b of document.querySelectorAll('.btn.tool')) b.onclick = () => this.setTool(b.dataset.tool);

    // scene fields
    $('#edScenePick').onchange = (e) => this.app.go(e.target.value);
    $('#edName').oninput = (e) => { this.scene.name = e.target.value; this.app.updateChrome(); this.commit(); };
    $('#edName').onchange = () => this.relabel();
    $('#edCode').oninput = (e) => { this.scene.code = e.target.value.toUpperCase(); this.app.updateChrome(); this.commit(); };
    $('#edDesc').oninput = (e) => { this.scene.description = e.target.value; this.commit(); };
    $('#edSetView').onclick = () => {
      const v = this.viewer;
      this.scene.initialView = { yaw: +v.yaw.toFixed(1), pitch: +v.pitch.toFixed(1), fov: Math.round(v.fov) };
      this.commit(); this.app.toast('Start view saved');
    };
    $('#edSetHome').onclick = () => { this.app.tour.homeScene = this.scene.id; this.commit(); this.app.updateChrome(); this.app.toast(`${this.scene.name} is now Home`); };
    $('#edPlacePin').onclick = () => this.app.openMap({ placePinFor: this.scene.id });
    $('#edAim').onclick = () => this.app.openMap({ aimFor: this.scene.id });
    const setGeo = () => {
      const raw = $('#edLat').value.trim();
      // accept "lat, lng" or a Google Maps link pasted into the Latitude box
      const m = raw.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
      if (m) { $('#edLat').value = m[1]; $('#edLng').value = m[2]; }
      const lat = parseFloat($('#edLat').value), lng = parseFloat($('#edLng').value);
      this.scene.geo = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
      this.commit(); this.app.updateDirections();
    };
    $('#edLat').onchange = setGeo; $('#edLng').onchange = setGeo;
    $('#edFile').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) this.uploadImage(f); };
    $('#edAddScene').onclick = () => this.addScene();
    $('#edDelScene').onclick = () => this.deleteScene();

    // drag & drop images onto the editor drop zone or the panorama
    const dz = $('#edDrop');
    const over = (on) => (e) => { e.preventDefault(); dz.classList.toggle('over', on); };
    for (const el of [dz, $('#stage')]) {
      el.addEventListener('dragover', (e) => { if (this.active) over(true)(e); });
      el.addEventListener('dragleave', over(false));
      el.addEventListener('drop', (e) => {
        over(false)(e);
        if (!this.active) return this.app.toast('Open Edit mode to add 360 images');
        const f = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'));
        if (f) this.uploadImage(f);
      });
    }

    // hotspot fields
    for (const b of document.querySelectorAll('#hsType button')) b.onclick = () => {
      const hs = this.sel; if (!hs || hs.type === b.dataset.type) return;
      hs.type = b.dataset.type;
      if (hs.type === 'info') { hs.title ??= 'Info'; hs.text ??= ''; } else { hs.target ??= ''; hs.rotation ??= 0; }
      this.rebuild(hs); this.renderHotspot();
    };
    $('#hsTarget').onchange = (e) => this.linkTarget(e.target.value);
    $('#hsLabel').onchange = (e) => { this.sel.label = e.target.value.trim(); this.rebuild(this.sel); };
    $('#hsRot').oninput = (e) => {
      this.sel.rotation = +e.target.value; $('#hsRotOut').textContent = e.target.value + '°';
      this.rebuild(this.sel);
    };
    $('#hsTitle').onchange = (e) => { this.sel.title = e.target.value; this.rebuild(this.sel); };
    $('#hsText').oninput = (e) => { this.sel.text = e.target.value; this.commit(); };
    $('#hsImg').onchange = (e) => { this.sel.image = e.target.value.trim() || undefined; this.commit(); };
    const pos = () => {
      this.sel.yaw = norm(+$('#hsYaw').value || 0);
      this.sel.pitch = Math.max(-89, Math.min(89, +$('#hsPitch').value || 0));
      this.rebuild(this.sel);
    };
    $('#hsYaw').onchange = pos; $('#hsPitch').onchange = pos;
    $('#hsGo').onclick = () => { if (this.app.scene(this.sel?.target)) this.app.go(this.sel.target, { via: this.sel }); };
    $('#hsLook').onclick = () => this.sel && this.viewer.lookAt(this.sel.yaw, this.sel.type === 'nav' ? -22 : Math.max(-60, this.sel.pitch + 10));
    $('#hsDelete').onclick = () => {
      const hs = this.sel; if (!hs) return;
      this.scene.hotspots = this.scene.hotspots.filter((h) => h !== hs);
      this.viewer.setHotspots(this.scene.hotspots);
      this.selectHotspot(null); this.tab('scene'); this.commit();
    };
    window.addEventListener('keydown', (e) => {
      if (!this.active || e.target.closest('input, textarea, select')) return;
      if ((e.key === 'Delete') && this.sel) $('#hsDelete').click();
    });

    // tour tab
    $('#tourTitleIn').oninput = (e) => { this.app.tour.title = e.target.value; this.app.updateChrome(); this.commit(); };
    $('#edExport').onclick = () => this.exportTour();
    $('#edExportImgs').onclick = () => this.exportImages();
    $('#edImport').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) this.importTour(f); };
    $('#edReset').onclick = async () => {
      if (!confirm('Reset the tour to defaults? This removes every hotspot, link and uploaded image saved in this browser.')) return;
      clearSavedTour(); await images.clear(); location.hash = ''; location.reload();
    };
  }

  // ---------- scene ----------
  renderScene() {
    const sc = this.scene; if (!sc) return;
    $('#edSceneTitle').textContent = sc.name;
    const pick = $('#edScenePick');
    pick.innerHTML = this.app.sortedScenes().map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml((s.code ? s.code + ' · ' : '') + s.name)}</option>`).join('');
    pick.value = sc.id;
    for (const [id, v] of [['#edName', sc.name], ['#edCode', sc.code || ''], ['#edDesc', sc.description || ''], ['#edLat', sc.geo?.lat ?? ''], ['#edLng', sc.geo?.lng ?? '']]) {
      if (document.activeElement !== $(id)) $(id).value = v;
    }
    $('#edSetHome').disabled = sc.id === this.app.tour.homeScene;
    $('#edSetHome').textContent = sc.id === this.app.tour.homeScene ? '⌂ Home scene' : 'Make home scene';
    $('#edDelScene').disabled = sc.id === this.app.tour.homeScene;
    $('#edAimHelp').textContent = !sc.mapPos
      ? 'Place this scene on the map to show which way visitors are facing.'
      : sc.mapHeading == null
        ? 'Direction cone off: turn to face a landmark, click Set map direction, then click that landmark on the map.'
        : 'Direction cone on. To fix it, face a landmark and click Set map direction again.';
    this.renderThumb();
    this.renderHsList();
    if (this.sel && !sc.hotspots.includes(this.sel)) this.selectHotspot(null);
  }

  async renderThumb() {
    const sc = this.scene, img = $('#edThumb');
    const blob = await images.get(sc.id);
    if (img._url) URL.revokeObjectURL(img._url), (img._url = null);
    if (blob) {
      img._url = img.src = URL.createObjectURL(blob);
      $('#edImgStatus').textContent = `Uploaded · saved as ${sc.image}`;
    } else if (!sc._placeholder) {
      img.src = sc.image;
      $('#edImgStatus').textContent = `Loaded from ${sc.image}`;
    } else {
      img.removeAttribute('src');
      $('#edImgStatus').textContent = `No image yet. Upload one, or add ${sc.image}`;
    }
  }

  renderHsList() {
    const ul = $('#edHsList'); if (!this.scene) return;
    ul.innerHTML = '';
    for (const hs of this.scene.hotspots) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      if (hs === this.sel) b.className = 'sel';
      const t = hs.type === 'nav' ? (this.app.scene(hs.target)?.name ? '→ ' + this.app.scene(hs.target).name : 'Unlinked arrow') : (hs.title || 'Info');
      b.innerHTML = `${hs.type === 'nav' ? ICON_NAV : ICON_INFO}<span>${escapeHtml(hs.label && hs.type === 'nav' ? hs.label : t)}</span><small>${Math.round(hs.yaw)}°</small>`;
      b.onclick = () => { this.selectHotspot(hs); this.viewer.lookAt(hs.yaw, hs.type === 'nav' ? -22 : Math.max(-60, hs.pitch + 10)); };
      li.appendChild(b); ul.appendChild(li);
    }
    if (!this.scene.hotspots.length) ul.innerHTML = '<li class="help">No hotspots in this scene yet.</li>';
  }

  relabel() {
    // arrows without a custom label show the target's name: rebuild them everywhere
    this.viewer.setHotspots(this.scene.hotspots);
    this.renderScene();
  }

  async uploadImage(file) {
    const sc = this.scene;
    try {
      const bmp = await createImageBitmap(file);
      const ratio = bmp.width / bmp.height; bmp.close?.();
      if (Math.abs(ratio - 2) > 0.08) this.app.toast(`Heads up: image is ${ratio.toFixed(2)}:1 — 360° photos should be 2:1`, 4000);
    } catch (e) { return this.app.toast('That file is not a readable image'); }
    const ext = (file.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
    await images.put(sc.id, file);
    sc.image = `panos/${sc.id}.${ext}`;
    sc.imageVersion = (sc.imageVersion || 0) + 1;
    this.viewer.invalidate(sc.id);
    this.commit();
    const cur = { yaw: this.viewer.yaw, pitch: this.viewer.pitch, fov: this.viewer.fov };
    const tex = await this.viewer.show(sc, { view: cur });
    sc._placeholder = !!tex.userData.placeholder;
    this.renderScene();
    this.app.toast(`360° image added to ${sc.name}`);
  }

  addScene() {
    const name = prompt('Name of the new place:');
    if (!name) return;
    let id = slug(name), n = 2;
    while (this.app.scene(id)) id = slug(name) + '-' + n++;
    this.app.tour.scenes[id] = {
      id, name: name.trim(), code: '', description: '', image: `panos/${id}.jpg`,
      initialView: { yaw: 0, pitch: 0, fov: 75 }, mapPos: null, hotspots: [],
    };
    this.commit();
    this.app.go(id);
    this.app.toast('Scene created — upload its 360 image');
  }

  async deleteScene() {
    const sc = this.scene;
    if (sc.id === this.app.tour.homeScene) return;
    if (!confirm(`Delete "${sc.name}"? Arrows that point to it will become unlinked.`)) return;
    for (const s of this.app.scenes) for (const h of s.hotspots) if (h.target === sc.id) h.target = '';
    delete this.app.tour.scenes[sc.id];
    await images.del(sc.id);
    this.app.history = this.app.history.filter((id) => id !== sc.id);
    this.commit();
    this.app.go(this.app.tour.homeScene, { push: false });
  }

  // ---------- hotspot ----------
  renderHotspot() {
    const hs = this.sel;
    $('#hsEmpty').hidden = !!hs; $('#hsForm').hidden = !hs;
    if (!hs) return;
    for (const b of document.querySelectorAll('#hsType button')) b.classList.toggle('active', b.dataset.type === hs.type);
    for (const el of document.querySelectorAll('#hsForm [data-for]')) el.hidden = el.dataset.for !== hs.type;
    const opts = ['<option value="">— Choose a scene —</option>']
      .concat(this.app.sortedScenes().filter((s) => s.id !== this.scene.id)
        .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml((s.code ? s.code + ' · ' : '') + s.name)}</option>`));
    $('#hsTarget').innerHTML = opts.join('');
    $('#hsTarget').value = hs.target || '';
    $('#hsLabel').value = hs.label || '';
    $('#hsLabel').placeholder = this.app.scene(hs.target)?.name || 'Defaults to scene name';
    $('#hsRot').value = hs.rotation || 0; $('#hsRotOut').textContent = (hs.rotation || 0) + '°';
    $('#hsTitle').value = hs.title || ''; $('#hsText').value = hs.text || ''; $('#hsImg').value = hs.image || '';
    $('#hsYaw').value = hs.yaw; $('#hsPitch').value = hs.pitch;
    $('#hsPitch').closest('.field').hidden = hs.type === 'nav'; // arrows always sit on the ground ring
    $('#hsGo').hidden = hs.type !== 'nav';
  }

  linkTarget(targetId) {
    const hs = this.sel; if (!hs) return;
    hs.target = targetId;
    this.rebuild(hs);
    this.renderHotspot();
    const target = this.app.scene(targetId);
    if (!target || !$('#hsTwoWay').checked) return;
    const back = target.hotspots.find((h) => h.type === 'nav' && h.target === this.scene.id);
    if (back) return this.app.toast(`Linked. ${target.name} already has an arrow back here.`);
    target.hotspots.push({ id: uid(), type: 'nav', target: this.scene.id, yaw: norm(hs.yaw + 180), pitch: hs.pitch, label: '', rotation: 0 });
    this.commit();
    this.app.toast(`Linked both ways — a return arrow was added in ${target.name}`, 3200);
  }

  // ---------- tour ----------
  async renderTour() {
    $('#tourTitleIn').value = this.app.tour.title;
    const keys = new Set(await images.keys());
    const ul = $('#edChecklist');
    ul.innerHTML = '';
    for (const s of this.app.sortedScenes()) {
      const up = keys.has(s.id);
      const known = up || s._placeholder === false;
      const li = document.createElement('li');
      li.innerHTML = `<span>${escapeHtml((s.code ? s.code + ' · ' : '') + s.name)}</span><span class="${known ? 'ok' : 'miss'}">${up ? 'uploaded' : known ? 'file ✓' : (s._placeholder === undefined ? 'not checked' : 'missing')} · <code>${escapeHtml(s.image.split('/').pop())}</code></span>`;
      ul.appendChild(li);
    }
  }

  exportTour() {
    const clean = JSON.parse(JSON.stringify(this.app.tour, (k, v) => (k.startsWith('_') || k === 'imageVersion' ? undefined : v)));
    download('tour.json', new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' }));
    this.app.toast('tour.json downloaded — put it in the data/ folder');
  }

  async exportImages() {
    const keys = await images.keys();
    if (!keys.length) return this.app.toast('No uploaded images in this browser yet');
    for (const k of keys) {
      const sc = this.app.scene(k); if (!sc) continue;
      download(sc.image.split('/').pop(), await images.get(k));
      await new Promise((r) => setTimeout(r, 350));
    }
    this.app.toast(`${keys.length} image(s) downloaded — put them in the panos/ folder`, 3500);
  }

  async importTour(file) {
    try {
      const t = JSON.parse(await file.text());
      if (!t.scenes || !t.homeScene || !t.scenes[t.homeScene]) throw new Error('missing scenes or homeScene');
      for (const s of Object.values(t.scenes)) s.hotspots ||= [];
      t.map ||= this.app.tour.map;
      this.app.tour = t;
      this.app.save();
      setTimeout(() => { location.hash = ''; location.reload(); }, 300);
    } catch (e) {
      this.app.toast('Could not import: ' + e.message, 3500);
    }
  }
}
