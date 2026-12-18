// Persistence: tour JSON in localStorage, uploaded 360 images in IndexedDB.
import { defaultTour } from './defaults.js';

const KEY = 'campus-tour-v1';

export async function loadTour() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return mergeNewScenes(JSON.parse(saved));
  } catch (e) { /* storage blocked */ }
  try {
    const res = await fetch('data/tour.json', { cache: 'no-cache' });
    if (res.ok) return await res.json();
  } catch (e) { /* no published tour yet */ }
  return defaultTour();
}

// Keep a tour saved in this browser, but pick up scenes added to the defaults since it was saved.
function mergeNewScenes(tour) {
  const def = defaultTour();
  for (const [id, sc] of Object.entries(def.scenes)) if (!tour.scenes[id]) tour.scenes[id] = sc;
  for (const [id, sc] of Object.entries(tour.scenes)) if (!sc.geo && def.scenes[id]?.geo) sc.geo = def.scenes[id].geo;
  delete tour.scenes.N; // Food Court hidden for now (no photo yet); SAC-1 (O) has its photo since Nov 25
  // Nov 25 photo refresh: the Main Gate photo was retaken facing another way, so re-aim its start view and arrows.
  if ((tour.photoRev || 0) < 2 && tour.scenes.gate && def.scenes.gate) {
    const g = tour.scenes.gate, d = def.scenes.gate;
    g.initialView = d.initialView;
    if (d.mapHeading != null) g.mapHeading = d.mapHeading;
    for (const h of g.hotspots || []) {
      const dh = d.hotspots.find((x) => x.id === h.id);
      if (dh) { h.yaw = dh.yaw; h.pitch = dh.pitch; }
    }
    tour.photoRev = 2;
  }
  // Lotus Pond now opens facing the pond with the gate arrow ahead.
  if ((tour.photoRev || 0) < 3 && tour.scenes['lotus-pond'] && def.scenes['lotus-pond']) {
    tour.scenes['lotus-pond'].initialView = def.scenes['lotus-pond'].initialView;
    tour.photoRev = 3;
  }
  // Lotus Pond photo is turned 180 degrees from the old one: re-aim its arrows and its map direction.
  if ((tour.photoRev || 0) < 4 && tour.scenes['lotus-pond'] && def.scenes['lotus-pond']) {
    const l = tour.scenes['lotus-pond'], d = def.scenes['lotus-pond'];
    if (d.mapHeading != null) l.mapHeading = d.mapHeading;
    for (const h of l.hotspots || []) {
      const dh = d.hotspots.find((x) => x.id === h.id);
      if (dh) { h.yaw = dh.yaw; h.pitch = dh.pitch; }
    }
    tour.photoRev = 4;
  }
  // CEP opens facing its entrance.
  if ((tour.photoRev || 0) < 5 && tour.scenes.G && def.scenes.G) {
    tour.scenes.G.initialView = def.scenes.G.initialView;
    tour.photoRev = 5;
  }
  // SAC-1 is in the tour now: give the Open Air Theatre its arrow to it.
  if ((tour.photoRev || 0) < 6 && tour.scenes.amphi && def.scenes.amphi) {
    const hs = tour.scenes.amphi.hotspots || (tour.scenes.amphi.hotspots = []);
    if (!hs.some((h) => h.target === 'O')) { const d = def.scenes.amphi.hotspots.find((h) => h.target === 'O'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 6;
  }
  // Play Ground arrows (Nov 25): Faculty-4 removed; Open Air Theatre, SAC-1, SAC-2 and Basketball Court aimed from on-site screenshots.
  if ((tour.photoRev || 0) < 8 && tour.scenes.ground && def.scenes.ground) {
    const hs = (tour.scenes.ground.hotspots || []).filter((h) => h.target !== 'B');
    for (const d of def.scenes.ground.hotspots) {
      const h = hs.find((x) => x.target === d.target);
      if (h) { h.yaw = d.yaw; h.pitch = d.pitch; } else hs.push(JSON.parse(JSON.stringify(d)));
    }
    tour.scenes.ground.hotspots = hs;
    tour.photoRev = 8;
  }
  // Basketball Court: the Play Ground arrow and the map direction were re-aimed from an on-site view.
  if ((tour.photoRev || 0) < 9 && tour.scenes.basketball && def.scenes.basketball) {
    const b = tour.scenes.basketball, d = def.scenes.basketball;
    if (d.mapHeading != null) b.mapHeading = d.mapHeading;
    for (const h of b.hotspots || []) { const dh = d.hotspots.find((x) => x.id === h.id); if (dh) { h.yaw = dh.yaw; h.pitch = dh.pitch; } }
    tour.photoRev = 9;
  }
  // SAC-1: the arrow behind the camera leads to the Play Ground, not the Open Air Theatre.
  if ((tour.photoRev || 0) < 10 && tour.scenes.O && def.scenes.O) {
    const hs = (tour.scenes.O.hotspots || []).filter((h) => h.target !== 'amphi');
    for (const d of def.scenes.O.hotspots) {
      const h = hs.find((x) => x.target === d.target);
      if (h) { h.yaw = d.yaw; h.pitch = d.pitch; } else hs.push(JSON.parse(JSON.stringify(d)));
    }
    tour.scenes.O.hotspots = hs;
    tour.photoRev = 10;
  }
  // SAC-1 gets an arrow to its inside hall.
  if ((tour.photoRev || 0) < 11 && tour.scenes.O && def.scenes.O) {
    const hs = tour.scenes.O.hotspots || (tour.scenes.O.hotspots = []);
    if (!hs.some((h) => h.target === 'O-inside')) { const d = def.scenes.O.hotspots.find((h) => h.target === 'O-inside'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 11;
  }
  // SAC-1 (inside): no text label on the exit arrow.
  if ((tour.photoRev || 0) < 12 && tour.scenes['O-inside']) {
    for (const h of tour.scenes['O-inside'].hotspots || []) h.hideLabel = true;
    tour.photoRev = 12;
  }
  // SAC-1 (inside): the exit arrow now opens the courtyard photo.
  if ((tour.photoRev || 0) < 13 && tour.scenes['O-inside']) {
    for (const h of tour.scenes['O-inside'].hotspots || []) if (h.target === 'O') { h.target = 'sac1-court'; h.id = 'O-inside-sac1-court'; h.hideLabel = true; }
    tour.photoRev = 13;
  }
  // SAC-1 Courtyard: add its arrow to the Open Air Theatre.
  if ((tour.photoRev || 0) < 14 && tour.scenes['sac1-court'] && def.scenes['sac1-court']) {
    const hs = tour.scenes['sac1-court'].hotspots || (tour.scenes['sac1-court'].hotspots = []);
    if (!hs.some((h) => h.target === 'amphi')) { const d = def.scenes['sac1-court'].hotspots.find((h) => h.target === 'amphi'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 14;
  }
  // SAC-1 Courtyard: add its arrow to the Canteen.
  if ((tour.photoRev || 0) < 15 && tour.scenes['sac1-court'] && def.scenes['sac1-court']) {
    const hs = tour.scenes['sac1-court'].hotspots || (tour.scenes['sac1-court'].hotspots = []);
    if (!hs.some((h) => h.target === 'M')) { const d = def.scenes['sac1-court'].hotspots.find((h) => h.target === 'M'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 15;
  }
  // Canteen: its CEP arrow now opens the CEP approach photo (CEP Block), which leads on to the CEP entrance.
  if ((tour.photoRev || 0) < 16 && tour.scenes.M) {
    for (const h of tour.scenes.M.hotspots || []) if (h.target === 'G') { h.target = 'cep-front'; h.id = 'M-cep-front'; h.label = 'CEP'; }
    tour.photoRev = 16;
  }
  // CEP Block: the arrow at the doors opens the inside photo (no label) instead of the CEP entrance scene.
  if ((tour.photoRev || 0) < 17 && tour.scenes['cep-front']) {
    for (const h of tour.scenes['cep-front'].hotspots || []) if (h.target === 'G') { h.target = 'cep-inside'; h.id = 'cep-front-cep-inside'; h.hideLabel = true; delete h.label; }
    tour.photoRev = 17;
  }
  // CEP Block: add its arrow to the Boys Hostel.
  if ((tour.photoRev || 0) < 18 && tour.scenes['cep-front'] && def.scenes['cep-front']) {
    const hs = tour.scenes['cep-front'].hotspots || (tour.scenes['cep-front'].hotspots = []);
    if (!hs.some((h) => h.target === 'L')) { const d = def.scenes['cep-front'].hotspots.find((h) => h.target === 'L'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 18;
  }
  // CEP Block: the Canteen arrow sits on the paved road (not behind the camera).
  if ((tour.photoRev || 0) < 19 && tour.scenes['cep-front'] && def.scenes['cep-front']) {
    for (const h of tour.scenes['cep-front'].hotspots || []) {
      const d = def.scenes['cep-front'].hotspots.find((x) => x.target === h.target);
      if (h.target === 'M' && d) { h.yaw = d.yaw; h.pitch = d.pitch; }
    }
    tour.photoRev = 19;
  }
  // CEP Block: add its arrow to the Admin building.
  if ((tour.photoRev || 0) < 20 && tour.scenes['cep-front'] && def.scenes['cep-front']) {
    const hs = tour.scenes['cep-front'].hotspots || (tour.scenes['cep-front'].hotspots = []);
    if (!hs.some((h) => h.target === 'A')) { const d = def.scenes['cep-front'].hotspots.find((h) => h.target === 'A'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 20;
  }
  // CEP (inside): arrow to the courtyard photo (no label).
  if ((tour.photoRev || 0) < 21 && tour.scenes['cep-inside'] && def.scenes['cep-inside']) {
    const hs = tour.scenes['cep-inside'].hotspots || (tour.scenes['cep-inside'].hotspots = []);
    if (!hs.some((h) => h.target === 'cep-court')) { const d = def.scenes['cep-inside'].hotspots.find((h) => h.target === 'cep-court'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 21;
  }
  // CEP entrance: Canteen and Boys Hostel arrows removed; the arrow at the doors opens CEP (inside), no label.
  if ((tour.photoRev || 0) < 22 && tour.scenes.G && def.scenes.G) {
    const hs = (tour.scenes.G.hotspots || []).filter((h) => h.target !== 'M' && h.target !== 'L');
    if (!hs.some((h) => h.target === 'cep-inside')) { const d = def.scenes.G.hotspots.find((h) => h.target === 'cep-inside'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.scenes.G.hotspots = hs;
    tour.photoRev = 22;
  }
  // CEP Courtyard: no text label on the arrow back to the corridor.
  if ((tour.photoRev || 0) < 23 && tour.scenes['cep-court']) {
    for (const h of tour.scenes['cep-court'].hotspots || []) h.hideLabel = true;
    tour.photoRev = 23;
  }
  // CEP Courtyard: arrow to the CEP entrance (no label).
  if ((tour.photoRev || 0) < 24 && tour.scenes['cep-court'] && def.scenes['cep-court']) {
    const hs = tour.scenes['cep-court'].hotspots || (tour.scenes['cep-court'].hotspots = []);
    if (!hs.some((h) => h.target === 'G')) { const d = def.scenes['cep-court'].hotspots.find((h) => h.target === 'G'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    for (const h of hs) h.hideLabel = true;
    tour.photoRev = 24;
  }
  // CEP entrance: the arrow at the doors opens the CEP Courtyard (no label).
  if ((tour.photoRev || 0) < 25 && tour.scenes.G) {
    for (const h of tour.scenes.G.hotspots || []) if (h.target === 'cep-inside') { h.target = 'cep-court'; h.id = 'G-cep-court'; h.hideLabel = true; delete h.label; }
    tour.photoRev = 25;
  }
  // CEP entrance: the Library and Lotus Pond arrows are replaced by one unlabeled arrow to the garden path photo.
  if ((tour.photoRev || 0) < 26 && tour.scenes.G && def.scenes.G) {
    const hs = (tour.scenes.G.hotspots || []).filter((h) => h.target !== 'F' && h.target !== 'lotus-pond');
    if (!hs.some((h) => h.target === 'cep-path')) { const d = def.scenes.G.hotspots.find((h) => h.target === 'cep-path'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.scenes.G.hotspots = hs;
    tour.photoRev = 26;
  }
  // CEP entrance: the Lab arrow (over the green bin) is removed.
  if ((tour.photoRev || 0) < 27 && tour.scenes.G) {
    tour.scenes.G.hotspots = (tour.scenes.G.hotspots || []).filter((h) => h.target !== 'H');
    tour.photoRev = 27;
  }
  // CEP Garden Path: the CEP arrow goes straight down the path toward the building.
  if ((tour.photoRev || 0) < 28 && tour.scenes['cep-path'] && def.scenes['cep-path']) {
    for (const h of tour.scenes['cep-path'].hotspots || []) {
      const d = def.scenes['cep-path'].hotspots.find((x) => x.target === h.target);
      if (d) { h.yaw = d.yaw; h.pitch = d.pitch; }
    }
    tour.photoRev = 28;
  }
  // CEP Garden Path: add its arrow to the Admin building.
  if ((tour.photoRev || 0) < 29 && tour.scenes['cep-path'] && def.scenes['cep-path']) {
    const hs = tour.scenes['cep-path'].hotspots || (tour.scenes['cep-path'].hotspots = []);
    if (!hs.some((h) => h.target === 'A')) { const d = def.scenes['cep-path'].hotspots.find((h) => h.target === 'A'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 29;
  }
  // CEP Garden Path: add its arrow to the Lab.
  if ((tour.photoRev || 0) < 30 && tour.scenes['cep-path'] && def.scenes['cep-path']) {
    const hs = tour.scenes['cep-path'].hotspots || (tour.scenes['cep-path'].hotspots = []);
    if (!hs.some((h) => h.target === 'H')) { const d = def.scenes['cep-path'].hotspots.find((h) => h.target === 'H'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 30;
  }
  // CEP Garden Path: the arrow by the lamp post leads to the Lotus Pond (the CEP arrow goes down the path).
  if ((tour.photoRev || 0) < 31 && tour.scenes['cep-path'] && def.scenes['cep-path']) {
    const hs = tour.scenes['cep-path'].hotspots || (tour.scenes['cep-path'].hotspots = []);
    for (const h of hs) { const d = def.scenes['cep-path'].hotspots.find((x) => x.target === h.target); if (d) { h.yaw = d.yaw; h.pitch = d.pitch; } }
    if (!hs.some((h) => h.target === 'lotus-pond')) { const d = def.scenes['cep-path'].hotspots.find((h) => h.target === 'lotus-pond'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 31;
  }
  // CEP Garden Path: the Admin arrow is replaced by an unlabeled arrow, on the brick path, to the Garden Path Junction.
  if ((tour.photoRev || 0) < 32 && tour.scenes['cep-path'] && def.scenes['cep-path']) {
    const hs = (tour.scenes['cep-path'].hotspots || []).filter((h) => h.target !== 'A');
    if (!hs.some((h) => h.target === 'cep-sign')) { const d = def.scenes['cep-path'].hotspots.find((h) => h.target === 'cep-sign'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.scenes['cep-path'].hotspots = hs;
    tour.photoRev = 32;
  }
  // CEP entrance: the Admin arrow (over the hedge) is removed.
  if ((tour.photoRev || 0) < 33 && tour.scenes.G) {
    tour.scenes.G.hotspots = (tour.scenes.G.hotspots || []).filter((h) => h.target !== 'A');
    tour.photoRev = 33;
  }
  // Admin arrow on the CEP entrance (on the path) and Library arrow at the Garden Path Junction.
  if ((tour.photoRev || 0) < 34) {
    for (const [sid, tgt] of [['G', 'A'], ['cep-sign', 'F']]) {
      const sc = tour.scenes[sid], dsc = def.scenes[sid];
      if (!sc || !dsc) continue;
      const hs = sc.hotspots || (sc.hotspots = []);
      const d = dsc.hotspots.find((h) => h.target === tgt);
      const h = hs.find((x) => x.target === tgt);
      if (h && d) { h.yaw = d.yaw; h.pitch = d.pitch; } else if (d) hs.push(JSON.parse(JSON.stringify(d)));
    }
    tour.photoRev = 34;
  }
  // Nov 25 arrows: CEP entrance loses Admin; Junction swaps Library for Admin; Library swaps Faculty-1/2 for an unlabeled arrow into the Resource Centre.
  if ((tour.photoRev || 0) < 35) {
    if (tour.scenes.G) tour.scenes.G.hotspots = (tour.scenes.G.hotspots || []).filter((h) => h.target !== 'A');
    if (tour.scenes['cep-sign'] && def.scenes['cep-sign']) {
      const hs = (tour.scenes['cep-sign'].hotspots || []).filter((h) => h.target !== 'F');
      const d = def.scenes['cep-sign'].hotspots.find((h) => h.target === 'A'), h = hs.find((x) => x.target === 'A');
      if (h && d) { h.yaw = d.yaw; h.pitch = d.pitch; } else if (d) hs.push(JSON.parse(JSON.stringify(d)));
      tour.scenes['cep-sign'].hotspots = hs;
    }
    if (tour.scenes.F && def.scenes.F) {
      const hs = (tour.scenes.F.hotspots || []).filter((h) => h.target !== 'D' && h.target !== 'E');
      if (!hs.some((h) => h.target === 'library-hall')) { const d = def.scenes.F.hotspots.find((h) => h.target === 'library-hall'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
      tour.scenes.F.hotspots = hs;
    }
    tour.photoRev = 35;
  }
  // Lotus Pond: the Lab and Lecture Theatres arrows are replaced by one unlabeled arrow to the road photo.
  if ((tour.photoRev || 0) < 36 && tour.scenes['lotus-pond'] && def.scenes['lotus-pond']) {
    const hs = (tour.scenes['lotus-pond'].hotspots || []).filter((h) => h.target !== 'H' && h.target !== 'J');
    if (!hs.some((h) => h.target === 'lotus-road')) { const d = def.scenes['lotus-pond'].hotspots.find((h) => h.target === 'lotus-road'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.scenes['lotus-pond'].hotspots = hs;
    tour.photoRev = 36;
  }
  // Lotus Pond: the Library arrow becomes an unlabeled arrow to the road photo.
  if ((tour.photoRev || 0) < 37 && tour.scenes['lotus-pond'] && def.scenes['lotus-pond']) {
    const hs = (tour.scenes['lotus-pond'].hotspots || []).filter((h) => h.target !== 'F');
    if (!hs.some((h) => h.target === 'lotus-lib')) { const d = def.scenes['lotus-pond'].hotspots.find((h) => h.target === 'lotus-lib'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.scenes['lotus-pond'].hotspots = hs;
    tour.photoRev = 37;
  }
  // Lotus Pond: the CEP arrow becomes an unlabeled arrow to Pond Road; Library Road gets its Library arrow.
  if ((tour.photoRev || 0) < 38 && tour.scenes['lotus-pond'] && def.scenes['lotus-pond']) {
    const hs = (tour.scenes['lotus-pond'].hotspots || []).filter((h) => h.target !== 'G');
    if (!hs.some((h) => h.target === 'lotus-front')) { const d = def.scenes['lotus-pond'].hotspots.find((h) => h.target === 'lotus-front'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.scenes['lotus-pond'].hotspots = hs;
    const ll = tour.scenes['lotus-lib'];
    if (ll && !(ll.hotspots || []).some((h) => h.target === 'F')) { const d = def.scenes['lotus-lib'].hotspots.find((h) => h.target === 'F'); if (d) (ll.hotspots || (ll.hotspots = [])).push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 38;
  }
  // Library Road: Library arrow moved aside; unlabeled arrow further down the road.
  if ((tour.photoRev || 0) < 39 && tour.scenes['lotus-lib'] && def.scenes['lotus-lib']) {
    const hs = tour.scenes['lotus-lib'].hotspots || (tour.scenes['lotus-lib'].hotspots = []);
    for (const t of ['F', 'lotus-lib2']) {
      const d = def.scenes['lotus-lib'].hotspots.find((h) => h.target === t), h = hs.find((x) => x.target === t);
      if (h && d) { h.yaw = d.yaw; h.pitch = d.pitch; } else if (d) hs.push(JSON.parse(JSON.stringify(d)));
    }
    tour.photoRev = 39;
  }
  // Pond Road: add its arrow to the CEP.
  if ((tour.photoRev || 0) < 40 && tour.scenes['lotus-front'] && def.scenes['lotus-front']) {
    const hs = tour.scenes['lotus-front'].hotspots || (tour.scenes['lotus-front'].hotspots = []);
    if (!hs.some((h) => h.target === 'G')) { const d = def.scenes['lotus-front'].hotspots.find((h) => h.target === 'G'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 40;
  }
  // Library Road (further on): add its Library arrow.
  if ((tour.photoRev || 0) < 41 && tour.scenes['lotus-lib2'] && def.scenes['lotus-lib2']) {
    const hs = tour.scenes['lotus-lib2'].hotspots || (tour.scenes['lotus-lib2'].hotspots = []);
    if (!hs.some((h) => h.target === 'F')) { const d = def.scenes['lotus-lib2'].hotspots.find((h) => h.target === 'F'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 41;
  }
  // Library Road (further on): unlabeled arrow to the Resource Centre Path.
  if ((tour.photoRev || 0) < 42 && tour.scenes['lotus-lib2'] && def.scenes['lotus-lib2']) {
    const hs = tour.scenes['lotus-lib2'].hotspots || (tour.scenes['lotus-lib2'].hotspots = []);
    if (!hs.some((h) => h.target === 'lotus-path')) { const d = def.scenes['lotus-lib2'].hotspots.find((h) => h.target === 'lotus-path'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 42;
  }
  // Library Road (further on): unlabeled arrow to Library Road Fork.
  if ((tour.photoRev || 0) < 43 && tour.scenes['lotus-lib2'] && def.scenes['lotus-lib2']) {
    const hs = tour.scenes['lotus-lib2'].hotspots || (tour.scenes['lotus-lib2'].hotspots = []);
    { const d = def.scenes['lotus-lib2'].hotspots.find((h) => h.target === 'lotus-fork'), h = hs.find((x) => x.target === 'lotus-fork'); if (h && d) { h.yaw = d.yaw; h.pitch = d.pitch; } else if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 43;
  }
  // Library Road Fork: add its arrow to the Girls Hostel.
  if ((tour.photoRev || 0) < 44 && tour.scenes['lotus-fork'] && def.scenes['lotus-fork']) {
    const hs = tour.scenes['lotus-fork'].hotspots || (tour.scenes['lotus-fork'].hotspots = []);
    if (!hs.some((h) => h.target === 'Q')) { const d = def.scenes['lotus-fork'].hotspots.find((h) => h.target === 'Q'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 44;
  }
  // Library Road (further on): the Library arrow is removed.
  if ((tour.photoRev || 0) < 45 && tour.scenes['lotus-lib2']) {
    tour.scenes['lotus-lib2'].hotspots = (tour.scenes['lotus-lib2'].hotspots || []).filter((h) => h.target !== 'F');
    tour.photoRev = 45;
  }
  // Resource Centre Path: unlabeled arrow along the path.
  if ((tour.photoRev || 0) < 46 && tour.scenes['lotus-path'] && def.scenes['lotus-path']) {
    const hs = tour.scenes['lotus-path'].hotspots || (tour.scenes['lotus-path'].hotspots = []);
    if (!hs.some((h) => h.target === 'lotus-path2')) { const d = def.scenes['lotus-path'].hotspots.find((h) => h.target === 'lotus-path2'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 46;
  }
  // Nov 25: "Focal Point (Lotus Pond)" is now just "Lotus Pond"; Girls Hostel loses its Faculty-2 and Faculty-3 arrows.
  if ((tour.photoRev || 0) < 47) {
    if (tour.scenes['lotus-pond'] && def.scenes['lotus-pond']) { tour.scenes['lotus-pond'].name = def.scenes['lotus-pond'].name; tour.scenes['lotus-pond'].description = def.scenes['lotus-pond'].description; }
    if (tour.scenes['lotus-road'] && def.scenes['lotus-road']) { tour.scenes['lotus-road'].name = def.scenes['lotus-road'].name; tour.scenes['lotus-road'].description = def.scenes['lotus-road'].description; }
    if (tour.scenes.Q) tour.scenes.Q.hotspots = (tour.scenes.Q.hotspots || []).filter((h) => h.target !== 'C' && h.target !== 'D');
    tour.photoRev = 47;
  }
  // Resource Centre Path (further on): the return arrow is removed; a Faculty-3 arrow is added on the brick path.
  if ((tour.photoRev || 0) < 48 && tour.scenes['lotus-path2'] && def.scenes['lotus-path2']) {
    const hs = (tour.scenes['lotus-path2'].hotspots || []).filter((h) => h.target !== 'lotus-path');
    if (!hs.some((h) => h.target === 'C')) { const d = def.scenes['lotus-path2'].hotspots.find((h) => h.target === 'C'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.scenes['lotus-path2'].hotspots = hs;
    tour.photoRev = 48;
  }
  // Resource Centre Path (further on): add its Faculty-2 arrow.
  if ((tour.photoRev || 0) < 49 && tour.scenes['lotus-path2'] && def.scenes['lotus-path2']) {
    const hs = tour.scenes['lotus-path2'].hotspots || (tour.scenes['lotus-path2'].hotspots = []);
    if (!hs.some((h) => h.target === 'D')) { const d = def.scenes['lotus-path2'].hotspots.find((h) => h.target === 'D'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 49;
  }
  // Faculty-1: Main Gate arrow removed; Library arrow sits on the brick road.
  if ((tour.photoRev || 0) < 50 && tour.scenes.E && def.scenes.E) {
    const hs = (tour.scenes.E.hotspots || []).filter((h) => h.target !== 'gate');
    const d = def.scenes.E.hotspots.find((x) => x.target === 'F'), h = hs.find((x) => x.target === 'F');
    if (h && d) { h.yaw = d.yaw; h.pitch = d.pitch; } else if (d) hs.push(JSON.parse(JSON.stringify(d)));
    tour.scenes.E.hotspots = hs;
    tour.photoRev = 50;
  }
  // Faculty-1: Girls Hostel arrow removed; the arrow on the path beside the building now leads to Faculty-2.
  if ((tour.photoRev || 0) < 51 && tour.scenes.E && def.scenes.E) {
    const hs = (tour.scenes.E.hotspots || []).filter((h) => h.target !== 'Q');
    const d = def.scenes.E.hotspots.find((x) => x.target === 'D'), h = hs.find((x) => x.target === 'D');
    if (h && d) { h.yaw = d.yaw; h.pitch = d.pitch; } else if (d) hs.push(JSON.parse(JSON.stringify(d)));
    tour.scenes.E.hotspots = hs;
    tour.photoRev = 51;
  }
  // Faculty-2: remove the Faculty-3 (over the hedge), Bungalows and Girls Hostel arrows; the brick-path arrow now opens Faculty-3.
  if ((tour.photoRev || 0) < 52 && tour.scenes.D && def.scenes.D) {
    const hs = (tour.scenes.D.hotspots || []).filter((h) => h.target !== 'C' && h.target !== 'R' && h.target !== 'Q');
    const d = def.scenes.D.hotspots.find((x) => x.target === 'C');
    if (d) hs.push(JSON.parse(JSON.stringify(d)));
    tour.scenes.D.hotspots = hs;
    tour.photoRev = 52;
  }
  // Faculty-3: Faculty-4, Admin, Play Ground and SAC-2 arrows removed.
  if ((tour.photoRev || 0) < 53 && tour.scenes.C) {
    tour.scenes.C.hotspots = (tour.scenes.C.hotspots || []).filter((h) => !['B', 'A', 'ground', 'P'].includes(h.target));
    tour.photoRev = 53;
  }
  // Faculty-2 loses its Faculty-1 arrow; Faculty-3 loses its Faculty-2 and Girls Hostel arrows.
  if ((tour.photoRev || 0) < 54) {
    if (tour.scenes.D) tour.scenes.D.hotspots = (tour.scenes.D.hotspots || []).filter((h) => h.target !== 'E');
    if (tour.scenes.C) tour.scenes.C.hotspots = (tour.scenes.C.hotspots || []).filter((h) => h.target !== 'D' && h.target !== 'Q');
    tour.photoRev = 54;
  }
  // Faculty-3: a Faculty-4 arrow on the brick path.
  if ((tour.photoRev || 0) < 55 && tour.scenes.C && def.scenes.C) {
    const hs = tour.scenes.C.hotspots || (tour.scenes.C.hotspots = []);
    const d = def.scenes.C.hotspots.find((x) => x.target === 'B'), h = hs.find((x) => x.target === 'B');
    if (h && d) { h.yaw = d.yaw; h.pitch = d.pitch; } else if (d) hs.push(JSON.parse(JSON.stringify(d)));
    tour.photoRev = 55;
  }
  // Faculty-4: the Faculty-2 arrow is removed.
  if ((tour.photoRev || 0) < 56 && tour.scenes.B) {
    tour.scenes.B.hotspots = (tour.scenes.B.hotspots || []).filter((h) => h.target !== 'D');
    tour.photoRev = 56;
  }
  // Library: the Lotus Pond, CEP and Lab arrows are replaced by one unlabeled arrow to the Garden Path Junction.
  if ((tour.photoRev || 0) < 57 && tour.scenes.F && def.scenes.F) {
    const hs = (tour.scenes.F.hotspots || []).filter((h) => !['lotus-pond', 'G', 'H'].includes(h.target));
    if (!hs.some((h) => h.target === 'cep-sign')) { const d = def.scenes.F.hotspots.find((h) => h.target === 'cep-sign'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.scenes.F.hotspots = hs;
    tour.photoRev = 57;
  }
  // Library: the Main Gate arrow now opens Library Road.
  if ((tour.photoRev || 0) < 58 && tour.scenes.F) {
    for (const h of tour.scenes.F.hotspots || []) if (h.target === 'gate') { h.target = 'lotus-lib'; h.id = 'F-lotus-lib'; delete h.label; h.hideLabel = true; }
    tour.photoRev = 58;
  }
  // Library: make sure the Library Road arrow stays unlabeled.
  if ((tour.photoRev || 0) < 59 && tour.scenes.F) {
    for (const h of tour.scenes.F.hotspots || []) if (h.target === 'lotus-lib') h.hideLabel = true;
    tour.photoRev = 59;
  }
  // Library Road: the Library arrow points down the road beside the blue bin.
  if ((tour.photoRev || 0) < 60 && tour.scenes['lotus-lib'] && def.scenes['lotus-lib']) {
    const d = def.scenes['lotus-lib'].hotspots.find((x) => x.target === 'F');
    for (const h of tour.scenes['lotus-lib'].hotspots || []) if (h.target === 'F' && d) { h.yaw = d.yaw; h.pitch = d.pitch; }
    tour.photoRev = 60;
  }
  // Library Road Fork: unlabeled arrow down the road to Bamboo Road.
  if ((tour.photoRev || 0) < 61 && tour.scenes['lotus-fork'] && def.scenes['lotus-fork']) {
    const hs = tour.scenes['lotus-fork'].hotspots || (tour.scenes['lotus-fork'].hotspots = []);
    if (!hs.some((h) => h.target === 'lib-bamboo')) { const d = def.scenes['lotus-fork'].hotspots.find((h) => h.target === 'lib-bamboo'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 61;
  }
  // Every arrow the defaults mark as unlabeled stays unlabeled in saved tours too.
  if ((tour.photoRev || 0) < 62) {
    for (const [id, dsc] of Object.entries(def.scenes)) {
      const sc = tour.scenes[id]; if (!sc) continue;
      for (const dh of dsc.hotspots || []) {
        if (!dh.hideLabel) continue;
        for (const h of sc.hotspots || []) if (h.type === 'nav' && h.target === dh.target) { h.hideLabel = true; delete h.label; }
      }
    }
    tour.photoRev = 62;
  }
  // Library Road: the arrow straight ahead opens the Resource Centre Path, unlabeled.
  if ((tour.photoRev || 0) < 63 && tour.scenes['lotus-lib']) {
    for (const h of tour.scenes['lotus-lib'].hotspots || []) if (h.target === 'lotus-lib2') { h.target = 'lotus-path'; h.id = 'lotus-lib-lotus-path'; h.hideLabel = true; delete h.label; }
    tour.photoRev = 63;
  }
  // Library Road gets an unlabeled arrow to Library Road (further on); the Resource Centre Path arrow back to it sits on the concrete road.
  if ((tour.photoRev || 0) < 64 && tour.scenes['lotus-lib'] && def.scenes['lotus-lib']) {
    const hs = tour.scenes['lotus-lib'].hotspots || (tour.scenes['lotus-lib'].hotspots = []);
    if (!hs.some((h) => h.target === 'lotus-lib2')) { const d = def.scenes['lotus-lib'].hotspots.find((h) => h.target === 'lotus-lib2'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    const lp = tour.scenes['lotus-path'], dl = def.scenes['lotus-path'];
    if (lp && dl) { const d = dl.hotspots.find((x) => x.target === 'lotus-lib2'); for (const h of lp.hotspots || []) if (h.target === 'lotus-lib2' && d) { h.yaw = d.yaw; h.pitch = d.pitch; } }
    tour.photoRev = 64;
  }
  // Resource Centre Path: the arrow to Library Road (further on) stays unlabeled.
  if ((tour.photoRev || 0) < 65 && tour.scenes['lotus-path']) {
    for (const h of tour.scenes['lotus-path'].hotspots || []) if (h.target === 'lotus-lib2') { h.hideLabel = true; delete h.label; }
    tour.photoRev = 65;
  }
  // Bamboo Road: the arrow ahead now opens SAC-2.
  if ((tour.photoRev || 0) < 66 && tour.scenes['lib-bamboo']) {
    for (const h of tour.scenes['lib-bamboo'].hotspots || []) if (h.target === 'lotus-fork') { h.target = 'P'; h.id = 'lib-bamboo-P'; delete h.label; }
    tour.photoRev = 66;
  }
  // SAC-2: Girls Hostel and Faculty-3 arrows removed; Play Ground re-aimed; Placement and Admission Cell added.
  if ((tour.photoRev || 0) < 67 && tour.scenes.P && def.scenes.P) {
    const hs = (tour.scenes.P.hotspots || []).filter((h) => h.target !== 'Q' && h.target !== 'C');
    for (const d of def.scenes.P.hotspots) {
      const h = hs.find((x) => x.target === d.target);
      if (h) { h.yaw = d.yaw; h.pitch = d.pitch; } else hs.push(JSON.parse(JSON.stringify(d)));
    }
    tour.scenes.P.hotspots = hs;
    tour.photoRev = 67;
  }
  // Placement and Admission Cell: the SAC-2 arrow is removed.
  if ((tour.photoRev || 0) < 68 && tour.scenes.placement) {
    tour.scenes.placement.hotspots = (tour.scenes.placement.hotspots || []).filter((h) => h.target !== 'P');
    tour.photoRev = 68;
  }
  // Placement and Admission Cell: unlabeled arrow along the brick path to SAC-2.
  if ((tour.photoRev || 0) < 69 && tour.scenes.placement && def.scenes.placement) {
    const hs = tour.scenes.placement.hotspots || (tour.scenes.placement.hotspots = []);
    if (!hs.some((h) => h.target === 'P')) { const d = def.scenes.placement.hotspots.find((h) => h.target === 'P'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 69;
  }
  // SAC-2: unlabeled arrow across the lawn to Bamboo Road.
  if ((tour.photoRev || 0) < 70 && tour.scenes.P && def.scenes.P) {
    const hs = tour.scenes.P.hotspots || (tour.scenes.P.hotspots = []);
    if (!hs.some((h) => h.target === 'lib-bamboo')) { const d = def.scenes.P.hotspots.find((h) => h.target === 'lib-bamboo'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 70;
  }
  // Placement and Admission Cell: unlabeled arrow up the steps to the BSES veranda.
  if ((tour.photoRev || 0) < 71 && tour.scenes.placement && def.scenes.placement) {
    const hs = tour.scenes.placement.hotspots || (tour.scenes.placement.hotspots = []);
    if (!hs.some((h) => h.target === 'bses-hall')) { const d = def.scenes.placement.hotspots.find((h) => h.target === 'bses-hall'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 71;
  }
  // SAC-2: unlabeled arrow along the brick path to the SAC-2 Hall.
  if ((tour.photoRev || 0) < 72 && tour.scenes.P && def.scenes.P) {
    const hs = tour.scenes.P.hotspots || (tour.scenes.P.hotspots = []);
    if (!hs.some((h) => h.target === 'sac2-hall')) { const d = def.scenes.P.hotspots.find((h) => h.target === 'sac2-hall'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 72;
  }
  // Resource Centre Path: unlabeled arrow along the concrete road to Bamboo Road.
  if ((tour.photoRev || 0) < 73 && tour.scenes['lotus-path'] && def.scenes['lotus-path']) {
    const hs = tour.scenes['lotus-path'].hotspots || (tour.scenes['lotus-path'].hotspots = []);
    if (!hs.some((h) => h.target === 'lib-bamboo')) { const d = def.scenes['lotus-path'].hotspots.find((h) => h.target === 'lib-bamboo'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 73;
  }
  // Canteen: arrow down the Y-junction path to Canteen Central.
  if ((tour.photoRev || 0) < 74 && tour.scenes.M && def.scenes.M) {
    const hs = tour.scenes.M.hotspots || (tour.scenes.M.hotspots = []);
    if (!hs.some((h) => h.target === 'canteen-central')) { const d = def.scenes.M.hotspots.find((h) => h.target === 'canteen-central'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 74;
  }
  // Canteen Central is now called Food Court.
  if ((tour.photoRev || 0) < 75 && tour.scenes['canteen-central'] && def.scenes['canteen-central']) {
    tour.scenes['canteen-central'].name = def.scenes['canteen-central'].name;
    tour.scenes['canteen-central'].description = def.scenes['canteen-central'].description;
    tour.photoRev = 75;
  }
  // Food Court: arrow into the Canteen Building.
  if ((tour.photoRev || 0) < 76 && tour.scenes['canteen-central'] && def.scenes['canteen-central']) {
    const hs = tour.scenes['canteen-central'].hotspots || (tour.scenes['canteen-central'].hotspots = []);
    if (!hs.some((h) => h.target === 'canteen-building')) { const d = def.scenes['canteen-central'].hotspots.find((h) => h.target === 'canteen-building'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 76;
  }
  // Food Court: the Canteen return arrow is removed.
  if ((tour.photoRev || 0) < 77 && tour.scenes['canteen-central']) {
    tour.scenes['canteen-central'].hotspots = (tour.scenes['canteen-central'].hotspots || []).filter((h) => h.target !== 'M');
    tour.photoRev = 77;
  }
  // Canteen Building: arrow to the Mess.
  if ((tour.photoRev || 0) < 78 && tour.scenes['canteen-building'] && def.scenes['canteen-building']) {
    const hs = tour.scenes['canteen-building'].hotspots || (tour.scenes['canteen-building'].hotspots = []);
    if (!hs.some((h) => h.target === 'mess')) { const d = def.scenes['canteen-building'].hotspots.find((h) => h.target === 'mess'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 78;
  }
  // Boys Hostel: the CEP and Canteen arrows are removed.
  if ((tour.photoRev || 0) < 79 && tour.scenes.L) {
    tour.scenes.L.hotspots = (tour.scenes.L.hotspots || []).filter((h) => h.target !== 'G' && h.target !== 'M');
    tour.photoRev = 79;
  }
  // Boys Hostel: unlabeled arrow down the road to Hostel Road.
  if ((tour.photoRev || 0) < 80 && tour.scenes.L && def.scenes.L) {
    const hs = tour.scenes.L.hotspots || (tour.scenes.L.hotspots = []);
    if (!hs.some((h) => h.target === 'hostel-road')) { const d = def.scenes.L.hotspots.find((h) => h.target === 'hostel-road'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 80;
  }
  // Boys Hostel: the Lab and STP and RO Plant arrows are removed.
  if ((tour.photoRev || 0) < 81 && tour.scenes.L) {
    tour.scenes.L.hotspots = (tour.scenes.L.hotspots || []).filter((h) => h.target !== 'H' && h.target !== 'S');
    tour.photoRev = 81;
  }
  // Hostel Road: add its Lab arrow.
  if ((tour.photoRev || 0) < 82 && tour.scenes['hostel-road'] && def.scenes['hostel-road']) {
    const hs = tour.scenes['hostel-road'].hotspots || (tour.scenes['hostel-road'].hotspots = []);
    if (!hs.some((h) => h.target === 'H')) { const d = def.scenes['hostel-road'].hotspots.find((h) => h.target === 'H'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 82;
  }
  // Hostel Road: add its R O Plant, New Boys Hostel and CEP arrows.
  if ((tour.photoRev || 0) < 83 && tour.scenes['hostel-road'] && def.scenes['hostel-road']) {
    const hs = tour.scenes['hostel-road'].hotspots || (tour.scenes['hostel-road'].hotspots = []);
    for (const t of ['S', 'new-boys-hostel', 'G']) {
      if (!hs.some((h) => h.target === t)) { const d = def.scenes['hostel-road'].hotspots.find((h) => h.target === t); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    }
    tour.photoRev = 83;
  }
  // Lotus Pond Road: add its Lab arrow.
  if ((tour.photoRev || 0) < 84 && tour.scenes['lotus-road'] && def.scenes['lotus-road']) {
    const hs = tour.scenes['lotus-road'].hotspots || (tour.scenes['lotus-road'].hotspots = []);
    if (!hs.some((h) => h.target === 'H')) { const d = def.scenes['lotus-road'].hotspots.find((h) => h.target === 'H'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 84;
  }
  // Nov 26: Library Road's straight-ahead arrow leads to Library Road (further on); the Resource Centre swaps its Library arrow for Faculty-1.
  if ((tour.photoRev || 0) < 85) {
    for (const id of ['lotus-lib', 'library-hall']) {
      if (tour.scenes[id] && def.scenes[id]) tour.scenes[id].hotspots = JSON.parse(JSON.stringify(def.scenes[id].hotspots));
    }
    tour.photoRev = 85;
  }
  // Library Resource Centre: unlabeled arrow through the door into the library.
  if ((tour.photoRev || 0) < 86 && tour.scenes['library-hall'] && def.scenes['library-hall']) {
    tour.scenes['library-hall'].hotspots = JSON.parse(JSON.stringify(def.scenes['library-hall'].hotspots));
    tour.photoRev = 86;
  }
  // Bamboo Road: add its Canteen arrow.
  if ((tour.photoRev || 0) < 87 && tour.scenes['lib-bamboo'] && def.scenes['lib-bamboo']) {
    const hs = tour.scenes['lib-bamboo'].hotspots || (tour.scenes['lib-bamboo'].hotspots = []);
    if (!hs.some((h) => h.target === 'M')) { const d = def.scenes['lib-bamboo'].hotspots.find((h) => h.target === 'M'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 87;
  }
  // SAC-1 (inside): add the unlabeled arrow to SAC-1.
  if ((tour.photoRev || 0) < 88 && tour.scenes['O-inside'] && def.scenes['O-inside']) {
    const hs = tour.scenes['O-inside'].hotspots || (tour.scenes['O-inside'].hotspots = []);
    if (!hs.some((h) => h.target === 'O')) { const d = def.scenes['O-inside'].hotspots.find((h) => h.target === 'O'); if (d) hs.push(JSON.parse(JSON.stringify(d))); }
    tour.photoRev = 88;
  }
  // Lotus Pond Road: Lab arrow removed; the Lotus Pond arrow has no label.
  if ((tour.photoRev || 0) < 89 && tour.scenes['lotus-road'] && def.scenes['lotus-road']) {
    tour.scenes['lotus-road'].hotspots = JSON.parse(JSON.stringify(def.scenes['lotus-road'].hotspots));
    tour.photoRev = 89;
  }
  // Lotus Pond Road: unlabeled arrow to the Laboratory Building junction.
  if ((tour.photoRev || 0) < 90 && tour.scenes['lotus-road'] && def.scenes['lotus-road']) {
    tour.scenes['lotus-road'].hotspots = JSON.parse(JSON.stringify(def.scenes['lotus-road'].hotspots));
    tour.photoRev = 90;
  }
  // Laboratory Building Junction: add the Lab arrow on the brick path.
  if ((tour.photoRev || 0) < 91 && tour.scenes['lab-junction'] && def.scenes['lab-junction']) {
    tour.scenes['lab-junction'].hotspots = JSON.parse(JSON.stringify(def.scenes['lab-junction'].hotspots));
    tour.photoRev = 91;
  }
  // Laboratory Building Junction: new photo, so re-centre the Lab arrow on the brick path.
  if ((tour.photoRev || 0) < 92 && tour.scenes['lab-junction'] && def.scenes['lab-junction']) {
    tour.scenes['lab-junction'].description = def.scenes['lab-junction'].description;
    tour.scenes['lab-junction'].hotspots = JSON.parse(JSON.stringify(def.scenes['lab-junction'].hotspots));
    tour.photoRev = 92;
  }
  // Laboratory Building Junction: Lab arrow removed.
  if ((tour.photoRev || 0) < 93 && tour.scenes['lab-junction'] && def.scenes['lab-junction']) {
    tour.scenes['lab-junction'].hotspots = JSON.parse(JSON.stringify(def.scenes['lab-junction'].hotspots));
    tour.photoRev = 93;
  }
  // Laboratory Building Junction: unlabeled arrow to the fork by the Laboratory Building sign.
  if ((tour.photoRev || 0) < 94 && tour.scenes['lab-junction'] && def.scenes['lab-junction']) {
    tour.scenes['lab-junction'].hotspots = JSON.parse(JSON.stringify(def.scenes['lab-junction'].hotspots));
    tour.photoRev = 94;
  }
  // Laboratory Building Fork: labeled Lab arrow on the brick path.
  if ((tour.photoRev || 0) < 95 && tour.scenes['lab-fork'] && def.scenes['lab-fork']) {
    tour.scenes['lab-fork'].hotspots = JSON.parse(JSON.stringify(def.scenes['lab-fork'].hotspots));
    tour.photoRev = 95;
  }
  // Laboratory Building Fork: unlabeled arrow to the bike parking road.
  if ((tour.photoRev || 0) < 96 && tour.scenes['lab-fork'] && def.scenes['lab-fork']) {
    tour.scenes['lab-fork'].hotspots = JSON.parse(JSON.stringify(def.scenes['lab-fork'].hotspots));
    tour.photoRev = 96;
  }
  // Bike Parking Road: arrow to Lecture Theatre-2 & 3.
  if ((tour.photoRev || 0) < 97 && tour.scenes['parking-road'] && def.scenes['parking-road']) {
    tour.scenes['parking-road'].hotspots = JSON.parse(JSON.stringify(def.scenes['parking-road'].hotspots));
    tour.photoRev = 97;
  }
  // Bike Parking Road: arrow to the DG/Sub Station.
  if ((tour.photoRev || 0) < 98 && tour.scenes['parking-road'] && def.scenes['parking-road']) {
    tour.scenes['parking-road'].hotspots = JSON.parse(JSON.stringify(def.scenes['parking-road'].hotspots));
    tour.photoRev = 98;
  }
  // DG/Sub Station Room: New Boys Hostel arrow removed; Lecture Theatre-2 & 3 arrow moved to face the building across the road.
  if ((tour.photoRev || 0) < 99 && tour.scenes.T && def.scenes.T) {
    tour.scenes.T.hotspots = JSON.parse(JSON.stringify(def.scenes.T.hotspots));
    tour.photoRev = 99;
  }
  // DG/Sub Station Room: Lecture Theatre-1 and New Boys Hostel arrows placed from on-site views.
  if ((tour.photoRev || 0) < 100 && tour.scenes.T && def.scenes.T) {
    tour.scenes.T.hotspots = JSON.parse(JSON.stringify(def.scenes.T.hotspots));
    tour.photoRev = 100;
  }
  // DG/Sub Station Room: arrow along the road to Bike Parking Road.
  if ((tour.photoRev || 0) < 101 && tour.scenes.T && def.scenes.T) {
    tour.scenes.T.hotspots = JSON.parse(JSON.stringify(def.scenes.T.hotspots));
    tour.photoRev = 101;
  }
  // Lecture Theatre-2 & 3: the Lotus Pond arrow becomes an unlabeled arrow to the brick path.
  if ((tour.photoRev || 0) < 102 && tour.scenes.J && def.scenes.J) {
    tour.scenes.J.hotspots = JSON.parse(JSON.stringify(def.scenes.J.hotspots));
    tour.photoRev = 102;
  }
  // Lecture Theatre Path: unlabeled arrow to the garden lawn.
  if ((tour.photoRev || 0) < 103 && tour.scenes['lt-path'] && def.scenes['lt-path']) {
    tour.scenes['lt-path'].hotspots = JSON.parse(JSON.stringify(def.scenes['lt-path'].hotspots));
    tour.photoRev = 103;
  }
  // Lecture Theatre Path: labeled arrow to Lecture Theatre-2 & 3.
  if ((tour.photoRev || 0) < 104 && tour.scenes['lt-path'] && def.scenes['lt-path']) {
    tour.scenes['lt-path'].hotspots = JSON.parse(JSON.stringify(def.scenes['lt-path'].hotspots));
    tour.photoRev = 104;
  }
  // Garden Lawn Path: labeled Lab arrow toward the building entrance.
  if ((tour.photoRev || 0) < 105 && tour.scenes['lawn-path'] && def.scenes['lawn-path']) {
    tour.scenes['lawn-path'].hotspots = JSON.parse(JSON.stringify(def.scenes['lawn-path'].hotspots));
    tour.photoRev = 105;
  }
  // Garden Lawn Path: unlabeled arrow to the Laboratory Building Fork.
  if ((tour.photoRev || 0) < 107 && tour.scenes['lawn-path'] && def.scenes['lawn-path']) {
    tour.scenes['lawn-path'].hotspots = JSON.parse(JSON.stringify(def.scenes['lawn-path'].hotspots));
    tour.photoRev = 107;
  }
  // CEP Garden Path: the Lab arrow becomes an unlabeled arrow to the signpost fork.
  if ((tour.photoRev || 0) < 108 && tour.scenes['cep-path'] && def.scenes['cep-path']) {
    tour.scenes['cep-path'].hotspots = JSON.parse(JSON.stringify(def.scenes['cep-path'].hotspots));
    tour.photoRev = 108;
  }
  // Garden Signpost Fork: unlabeled arrow to the CEP Garden Path.
  if ((tour.photoRev || 0) < 109 && tour.scenes['signpost-fork'] && def.scenes['signpost-fork']) {
    tour.scenes['signpost-fork'].hotspots = JSON.parse(JSON.stringify(def.scenes['signpost-fork'].hotspots));
    tour.photoRev = 109;
  }
  // Garden Signpost Fork: Boys Hostel and Lab arrows.
  if ((tour.photoRev || 0) < 110 && tour.scenes['signpost-fork'] && def.scenes['signpost-fork']) {
    tour.scenes['signpost-fork'].hotspots = JSON.parse(JSON.stringify(def.scenes['signpost-fork'].hotspots));
    tour.photoRev = 110;
  }
  // Pins and map directions for the six newest spots (only where the saved tour has none yet).
  if ((tour.photoRev || 0) < 111) {
    for (const id of ['lab-junction', 'lab-fork', 'parking-road', 'lt-path', 'lawn-path', 'signpost-fork']) {
      const sc = tour.scenes[id], d = def.scenes[id];
      if (!sc || !d) continue;
      if (!sc.mapPos) sc.mapPos = d.mapPos;
      if (sc.mapHeading == null && d.mapHeading != null) sc.mapHeading = d.mapHeading;
    }
    tour.photoRev = 111;
  }
  // New campus map (DAU, map v2): take pins, names, codes and map directions from the defaults.
  if ((tour.mapVersion || 1) < (def.mapVersion || 1)) {
    for (const [id, sc] of Object.entries(tour.scenes)) {
      const d = def.scenes[id];
      if (!d) { sc.mapPos = null; delete sc.mapHeading; continue; }
      Object.assign(sc, { name: d.name, code: d.code, mapPos: d.mapPos });
      if (d.mapHeading != null) sc.mapHeading = d.mapHeading; else delete sc.mapHeading;
    }
    tour.map = def.map; tour.title = def.title; tour.mapVersion = def.mapVersion;
  }
  return tour;
}

export function saveTour(tour) {
  try { localStorage.setItem(KEY, JSON.stringify(tour)); return true; } catch (e) { return false; }
}

export function clearSavedTour() {
  try { localStorage.removeItem(KEY); } catch (e) {}
}

// ---- IndexedDB for image blobs ----
let dbp;
function db() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open('campus-tour', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('images');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbp;
}

async function tx(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction('images', mode);
    const r = fn(t.objectStore('images'));
    t.oncomplete = () => resolve(r && r.result);
    t.onerror = () => reject(t.error);
  });
}

export const images = {
  get: (key) => tx('readonly', (s) => s.get(key)).catch(() => null),
  put: (key, blob) => tx('readwrite', (s) => s.put(blob, key)),
  del: (key) => tx('readwrite', (s) => s.delete(key)),
  clear: () => tx('readwrite', (s) => s.clear()),
  keys: () => tx('readonly', (s) => s.getAllKeys()).catch(() => []),
};
