// Default tour built from the DAU (Dhirubhai Ambani University) campus map.
// Every lettered place on the map becomes a scene. Drop a 360° photo for each one
// into /panos (e.g. panos/A.jpg) or upload it from the in-app editor.
// mapPos is a 0..1 position on assets/campus-map.jpg.

const places = [
  ['gate', 'Main Gate', '', 650, 733, 'Entrance from DA-IICT Road.'],
  ['A', 'Admin', 'A', 784, 346, 'Administrative block.'],
  ['B', 'Faculty-4', 'B', 837, 361, ''],
  ['C', 'Faculty-3', 'C', 876, 421, ''],
  ['D', 'Faculty-2', 'D', 836, 494, ''],
  ['E', 'Faculty-1', 'E', 802, 550, ''],
  ['F', 'Library', 'F', 735, 485, 'Resource Centre and library.'],
  ['G', 'CEP', 'G', 630, 344, 'Centre for Continuing Education Programs.'],
  ['H', 'Lab', 'H', 322, 419, 'Laboratory complex.'],
  ['I', 'Lecture Theatre-1', 'I', 152, 476, ''],
  ['J', 'Lecture Theatre-2 & 3', 'J', 180, 531, 'Outside Lecture Theatres 2 and 3.'],
  ['K', 'Lecture Theatre-3 (inside)', 'K', 216, 569, ''],
  ['L', 'Boys Hostel', 'L', 481, 153, ''],
  ['M', 'Canteen', 'M', 661, 152, ''],
  // ['N', 'Food Court', 'N', 725, 172, ''],  // hidden until it has a 360 photo
  ['O', 'SAC-1', 'O', 831, 151, 'Student Activity Centre 1.'],
  ['P', 'SAC-2', 'P', 1041, 386, 'Student Activity Centre 2.'],
  ['Q', 'Girls Hostel', 'Q', 1059, 501, ''],
  ['R', 'Bungalows', 'R', 1088, 659, ''],
  ['S', 'STP and RO Plant', 'S', 125, 142, ''],
  ['T', 'DG/Sub Station Room', 'T', 47, 606, ''],
  // ['U', 'Classroom', 'U', 210, 402, ''],  // on the map, no 360 photo yet
  ['ground', 'Play Ground', '', 1010, 190, 'Main sports ground.'],
  ['basketball', 'Basketball Court', '', 1135, 78, 'Basketball courts beside the Play Ground.'],
  ['amphi', 'Open Air Theatre', '', 762, 160, 'Open air theatre between the Canteen and SAC-1.'],
  ['enter-dau', 'Enter DAU', '', 650, 693, 'The entrance avenue between the Main Gate and the Lotus Pond.'],
  ['lotus-pond', 'Lotus Pond', '', 650, 568, 'The lotus pond just inside the gate.'],
  ['new-boys-hostel', 'Boys Hostel (New)', 'L', 75, 408, 'The second Boys Hostel block, by Sargasan Road.'],
  ['lotus-path2', 'Resource Centre Path (further on)', '', null, null, 'The brick path forking beside the bamboo grove.'],
  ['hostel-road', 'Hostel Road', '', null, null, 'The brick road past the Boys Hostel, between the hedge and the bougainvillea.'],
  ['mess', 'Mess', '', null, null, 'The mess hall with long steel dining tables.'],
  ['canteen-building', 'Canteen Building', '', null, null, 'Inside the canteen building: the dining hall under the vaulted roof.'],
  ['canteen-central', 'Food Court', '', null, null, 'The shaded seating court beside the canteen stalls.'],
  ['sac2-hall', 'SAC-2 Hall', '', null, null, 'The covered hall around the SAC-2 courtyard.'],
  ['bses-hall', 'BSES Smart Energy Centre', '', null, null, 'The covered veranda outside the BSES Smart Energy Learning Centre.'],
  ['placement', 'Placement and Admission Cell', '', null, null, 'The Placement and Admission Cell office, reached by a brick path from SAC-2.'],
  ['lib-bamboo', 'Bamboo Road', '', null, null, 'The brick road between the bamboo groves, past the Technology and Law signs.'],
  ['lotus-fork', 'Library Road Fork', '', null, null, 'The fork in the road beyond the signpost.'],
  ['lotus-path', 'Resource Centre Path', '', null, null, 'The brick path towards the Faculty blocks and the Resource Centre.'],
  ['lotus-lib2', 'Library Road (further on)', '', null, null, 'Further along the road towards the Library.'],
  ['lotus-front', 'Pond Road', '', null, null, 'The road in front of the lotus pond, on the way to the CEP.'],
  ['lotus-lib', 'Library Road', '', null, null, 'The road from the Lotus Pond towards the Library.'],
  ['lab-junction', 'Laboratory Building Junction', '', 480, 540, 'The fork in the road, with a brick path between the two roads.'],
  ['lab-fork', 'Laboratory Building Fork', '', 400, 500, 'The fork by the Laboratory Building signpost, with a brick path between the two roads.'],
  ['parking-road', 'Bike Parking Road', '', 330, 585, 'The brick road beside the covered two-wheeler parking.'],
  ['lt-path', 'Lecture Theatre Path', '', 255, 500, 'A winding brick path through the trees near the lecture theatres.'],
  ['lawn-path', 'Garden Lawn Path', '', 380, 430, 'Brick paths around an open lawn with garden benches.'],
  ['signpost-fork', 'Garden Signpost Fork', '', 430, 380, 'Several brick paths meet at the signpost for the Laboratory Building and Lecture Theatres.'],
  ['lotus-road', 'Lotus Pond Road', '', null, null, 'The road around the Lotus Pond, towards the Lab and Lecture Theatres.'],
  ['library-inside', 'Library (inside)', '', null, null, 'Inside the library: the circulation desk and new-arrival shelves.'],
  ['library-hall', 'Library Resource Centre', '', null, null, 'The covered entrance hall of the Library and Resource Centre.'],
  ['cep-sign', 'Garden Path Junction', '', null, null, 'The junction of the garden paths, with the direction signboard.'],
  ['cep-path', 'CEP Garden Path', '', null, null, 'The garden path fork outside the CEP entrance.'],
  ['cep-court', 'CEP Courtyard', '', null, null, 'The garden courtyard in the middle of the CEP block.'],
  ['cep-inside', 'CEP (inside)', '', null, null, 'Inside the CEP block, the corridor around the courtyard.'],
  ['cep-front', 'CEP Block', '', null, null, 'The approach to the CEP block from the Canteen side.'],
  ['sac1-court', 'SAC-1 Courtyard', '', null, null, 'The shaded courtyard beside SAC-1.'],
  ['O-inside', 'SAC-1 (inside)', '', null, null, 'The indoor sports hall inside SAC-1.'],
  ['lt1-inside', 'Lecture Theatre-1 (inside)', '', null, null, ''],
  ['lt2-inside', 'Lecture Theatre-2 (inside)', '', null, null, ''],
];

// GPS of each spot, read from the 360 photos' camera metadata (used for "Get directions").
const GEO = {
  A: [23.188862, 72.627917], B: [23.189305, 72.627945], C: [23.189362, 72.628055],
  D: [23.189250, 72.628445], E: [23.189222, 72.628583], F: [23.188750, 72.628583],
  G: [23.188417, 72.628000], H: [23.187167, 72.628195], I: [23.186445, 72.628555],
  J: [23.186722, 72.628612], K: [23.186722, 72.628945], L: [23.187722, 72.627445],
  M: [23.188583, 72.627195], P: [23.190472, 72.627695],
  Q: [23.189805, 72.628362], R: [23.190000, 72.629195], S: [23.186000, 72.627222],
  T: [23.186083, 72.628917], gate: [23.188500, 72.629778], ground: [23.189945, 72.627555],
  'lotus-pond': [23.188500, 72.628638], 'enter-dau': [23.188500, 72.629504], amphi: [23.188885, 72.627060], 'new-boys-hostel': [23.186195, 72.628222],
  'lt1-inside': [23.186278, 72.628555], 'lt2-inside': [23.186528, 72.628638],
};
export const geoFor = (id) => (GEO[id] ? { lat: GEO[id][0], lng: GEO[id][1] } : null);

// Which way each photo faces on the campus map: map bearing of yaw 0, in degrees clockwise from map-up.
// Worked out from the sun's position at capture time, or from the spot's own building in view.
// Indoor shots have none: set them with Edit -> Set map direction if needed.
const HEADINGS = { basketball: 238.0, O: 75.0, gate: -164.0, "enter-dau": 0, "lotus-pond": -2.0, ground: 106.4, Q: 96.4, L: 57.5, S: 64.7, T: 155.0, P: -171.0, H: 139.0, A: 135.1, B: -174.8, C: 152.7, D: 21.0, E: -160.5, F: 81.5, J: 175.7, G: 174.0, M: -15.1, I: 87.7, amphi: 100, R: -167.0, "new-boys-hostel": -121.0, "lab-junction": 52, "lab-fork": -50, "parking-road": 25, "lt-path": -62, "lawn-path": 33, "signpost-fork": -55 };

// Arrows to neighbouring spots: [target, yaw in that photo].
const AUTO_LINKS = {
  "signpost-fork": [["cep-path", 126.0], ["L", 28.0], ["H", -55.0]], // unlabeled arrow to the CEP Garden Path; the path with the building on its right leads to the Boys Hostel; the path left of the signpost leads to the Lab
  "lawn-path": [["H", -75.0], ["lab-fork", 136.0]], // toward the building entrance across the lawn: the Lab; unlabeled arrow on the path past the benches and lamp pole, to the Laboratory Building Fork
  "lt-path": [["lawn-path", -176.0], ["J", -6.0]], // unlabeled arrow along the brick path past the wooden benches, to the lawn; the path ahead leads to Lecture Theatre-2 & 3
  "parking-road": [["J", -95.0], ["T", -164.0]], // the brick drive past the bike shed leads to Lecture Theatre-2 & 3; the road with the stone seats leads to the substation
  "lab-fork": [["H", 6.0], ["parking-road", -76.0]], // the brick path straight ahead leads to the Lab; unlabeled arrow along the left-hand road to the bike parking
  "lab-junction": [["lab-fork", -115.0]], // unlabeled arrow along the road with the stone seats, to the fork by the Laboratory Building sign
  A: [["B", -39.9], ["G", 127.0], ["M", -155.9]], // checked on site: Canteen is down the road
  B: [["C", -32.6], ["A", 90.0], ["ground", -122.7], ["amphi", 148.6]], // Nov 25: Faculty-2 arrow removed // checked on site: Admin is the building down the path
  C: [["B", -78.0]], // Nov 25: all arrows removed except Faculty-4, which sits on the brick path towards the Faculty Block IV doors
  D: [["F", -123.5], ["C", 63.0]], // Nov 25: hedge Faculty-3, Bungalows and Girls Hostel arrows removed; the brick-path arrow now leads to Faculty-3
  E: [["D", -127.0], ["F", 134.0], ["R", -71.6]], // Nov 25: Main Gate arrow removed; Library arrow moved onto the brick road; Girls Hostel arrow removed and its spot now leads to Faculty-2
  F: [["library-hall", 3.0], ["lotus-lib", 113.1], ["cep-sign", -160.0]], // the former Main Gate arrow now leads to Library Road // checked on site: Faculty-2 and Faculty-1 are across the courtyard
  G: [["cep-court", 177.0], ["cep-path", -12.0]], // Nov 25: Canteen and Boys Hostel arrows removed; the arrow at the doors opens the CEP Courtyard; the Library and Lotus Pond arrows were replaced by one unlabeled arrow down the garden path; the Lab arrow (behind the green bin) and the Admin arrow (over the hedge) were removed
  H: [["J", 70.9], ["I", 84.6], ["L", -66.0], ["S", 150.7], ["G", -31.6], ["F", -17.6]], // camera stood on the lawn north of the Lab (GPS was ~60 m off); fitted to on-site pointers
  I: [["J", 15.0], ["new-boys-hostel", -124.9], ["T", 141.4], ["H", -44.1], ["S", -105.7]],
  J: [["I", 107.0], ["H", -145.8], ["new-boys-hostel", 130.6], ["T", 72.3], ["lt-path", -81.2]],
  L: [["hostel-road", 138.0]], // Nov 25: Lab and STP and RO Plant arrows removed // Nov 25: Canteen and CEP arrows removed
  M: [["amphi", 85.0], ["A", 174.3], ["cep-front", -150.5], ["L", -88.1], ["canteen-central", 2.0]], // checked on site: SAC-1 is down the path past the Cafeteria sign
  amphi: [["M", 177.5], ["ground", -4.3], ["B", 58.6], ["O", -75.0]], // photo taken in the open-air theatre arena (GPS was ~90 m off); checked on site
  P: [["ground", -150.0], ["placement", -2.0], ["lib-bamboo", 92.0], ["sac2-hall", -42.0]], // Nov 25: Girls Hostel, Faculty-3 arrows removed; Play Ground on the field side; Placement and Admission Cell along the brick path
  Q: [["R", 71.3], ["P", -47.3]], // Faculty-3 and Faculty-2 arrows removed (Nov 25)
  R: [["Q", 154.7], ["E", 114.9]],
  S: [["L", 34.0], ["new-boys-hostel", 105.3]], // checked on site: Boys Hostel (big L) is past the plant beds
  T: [["I", 141.0], ["J", -172.0], ["new-boys-hostel", 121.0], ["parking-road", -134.0]], // Lecture Theatre-1 past the green bin; Lecture Theatre-2 & 3 faces the building across the road; New Boys Hostel along the road past the parking shed
  "O-inside": [["sac1-court", 59.0], ["O", -95.0]], // out through the lit doorway into the courtyard; the double doors on the net side lead to SAC-1
  "cep-front": [["cep-inside", 9.0], ["M", -127.0], ["L", 121.0], ["A", -50.0]], // CEP block straight ahead (the arrow at the doors goes inside); the paved road to the left of the entrance leads to the Canteen; the path on the right leads to the Boys Hostel; the grass beside the leaning tree leads to the Admin building
  "cep-inside": [["cep-front", 180.0], ["cep-court", 0.0]], // back out through the glass doors; the arrow facing the garden opens the courtyard
  "lotus-path2": [["C", -135.0], ["D", 42.0]], // Resource Centre Path arrow removed; the left-hand brick path leads on to Faculty-3 and the hedge-lined curve on the right to Faculty-2
  "hostel-road": [["L", 0.0], ["H", -36.0], ["S", -80.0], ["new-boys-hostel", -165.0], ["G", 22.0]], // R O plant, New Boys Hostel and CEP arrows: positions estimated from the panorama (screenshots were not saved) // back towards the Boys Hostel (a guess from the photo)
  "mess": [["canteen-building", 95.0]], // back out through the doorway (a guess from the photo)
  "canteen-building": [["canteen-central", 0.0], ["mess", -80.0]], // out through the main opening to the court (a guess from the photo)
  "canteen-central": [["canteen-building", 8.0]], // return arrow to the Canteen removed (Nov 25) // back to the Canteen entrance path (a guess from the photo)
  "sac2-hall": [["P", -12.0]], // back out along the brick path (a guess from the photo)
  "bses-hall": [["placement", -165.0]], // back out to the steps and path (a guess from the photo)
  "placement": [["P", -8.0], ["bses-hall", 162.0]], // unlabeled arrow along the hedged brick path to SAC-2
  "lib-bamboo": [["P", 180.0], ["M", 74.0]], // the arrow ahead on the red-earth road leads to SAC-2 (and SAC-2 leads back here across the lawn)
  "lotus-fork": [["lotus-lib2", 180.0], ["Q", -20.0], ["lib-bamboo", -112.0]], // back along the road (a guess from the photo)
  "lotus-path": [["lotus-lib2", -92.0], ["lotus-path2", 18.0], ["lib-bamboo", 130.0]], // back to the road (a guess from the photo)
  "lotus-lib2": [["lotus-lib", 180.0], ["lotus-path", -100.0], ["lotus-fork", -6.0]], // Library arrow removed // back along the road (a guess from the photo)
  "lotus-front": [["lotus-pond", 13.0], ["G", 160.0]], // back to the Lotus Pond (a guess from the photo)
  "lotus-lib": [["lotus-pond", 180.0], ["F", -52.0], ["lotus-lib2", 6.0]], // Nov 26: the arrow straight ahead leads to Library Road (further on) // back towards the pond (the pond rim is behind the camera)
  "lotus-road": [["lotus-pond", 0.0], ["lab-junction", -178.0]], // unlabeled arrow back to the Lotus Pond; unlabeled arrow along the shaded road to the Laboratory Building junction; Lab arrow removed
  "library-inside": [["library-hall", -4.0]], // out through the entrance gates and door
  "library-hall": [["E", 94.0], ["library-inside", -4.0]], // Nov 26: Library arrow removed; the brick road leads to Faculty-1
  "cep-sign": [["cep-path", -83.0], ["A", 72.0]], // Library arrow removed; Admin on the curving path // back along the path (a guess from the photo)
  "cep-path": [["G", 2.0], ["cep-sign", 68.0], ["signpost-fork", -95.0], ["lotus-pond", -160.0]], // this photo looks back toward the CEP building: the arrow goes straight down the brick path to the CEP entrance; the right-hand path (the arrow sits on the brick path) leads on to the Garden Path Junction and the left-hand path to the Lab; the old CEP arrow by the lamp post now leads to the Lotus Pond
  "cep-court": [["cep-inside", -164.0], ["G", 16.0]], // back to the corridor (behind the camera); the glass doors straight ahead lead to the CEP entrance
  "sac1-court": [["O-inside", -170.0], ["amphi", -97.0], ["M", 20.0]], // back through the SAC-1 doors (far left of the photo); the gravel between the two trunks leads to the Open Air Theatre; the paved path past the scooter leads to the Canteen
  O: [["ground", -172.0], ["O-inside", 16.0]], // SAC-1: the arrow behind the camera, across the field, goes to the Play Ground (not the Open Air Theatre)
  gate: [["enter-dau", 166.0]], // single "Enter DAU" arrow through the gate (new Nov 25 photo: the gate is at yaw ~166)
  "enter-dau": [["lotus-pond", 0], ["gate", 180]],
  ground: [["P", -133.4], ["basketball", 123.0], ["amphi", -58.4], ["O", -17.0]], // Nov 25: Faculty-4 arrow removed; Basketball Court added; Open Air Theatre arrow moved to the spot shown on site
  basketball: [["ground", -10.0]], // Play Ground is through the trees past the stepped mound (on-site view, Nov 25)
  "lotus-pond": [["lotus-lib", 82.4], ["lotus-front", -4.1], ["gate", -176.1], ["lotus-road", -73.0]], // Nov 25 photo faces the opposite way: every arrow turned 180 degrees (the gate is behind the camera)
  "new-boys-hostel": [["I", -96.2], ["J", -112.7], ["T", -47.2], ["S", 111.0]],
};

const MAP_W = 1252, MAP_H = 848;

export function defaultTour() {
  const scenes = {};
  for (const [id, name, code, x, y, desc] of places) {
    scenes[id] = {
      id, name, code, description: desc,
      image: `panos/${id}.jpg`,
      initialView: { yaw: 0, pitch: 0, fov: 75 },
      geo: geoFor(id),
      mapPos: x == null ? null : { x: +(x / MAP_W).toFixed(4), y: +(y / MAP_H).toFixed(4) },
      hotspots: [],
    };
  }
  const link = (a, b, yaw) => {
    scenes[a].hotspots.push({ id: `${a}-${b}`, type: 'nav', target: b, yaw, pitch: -20, label: scenes[b].name });
  };
  // Direction arrows between neighbouring spots, aimed from the photos' GPS positions (see HEADINGS).
  for (const [from, list] of Object.entries(AUTO_LINKS)) for (const [to, yaw] of list) if (scenes[from] && scenes[to]) link(from, to, yaw);
  for (const [id, h] of Object.entries(HEADINGS)) if (scenes[id]) scenes[id].mapHeading = h;
  // The Focal Point opens facing the pond and the CEP side (not the gate road).
  scenes['lotus-pond'].initialView = { yaw: 2, pitch: 0, fov: 75 };      // opens facing the pond (the sign on the left); the Main Gate is behind the camera
  scenes['lotus-pond'].hotspots.find((h) => h.target === 'lotus-front').hideLabel = true;   // the CEP arrow is now an unlabeled arrow to the pond-front photo
  scenes['lotus-pond'].hotspots.find((h) => h.target === 'lotus-lib').hideLabel = true;   // the Library arrow is now an unlabeled arrow to the road photo
  scenes['lotus-pond'].hotspots.find((h) => h.target === 'lotus-road').hideLabel = true;   // Lab and Lecture Theatres arrows replaced by one unlabeled arrow down the road
  scenes.basketball.initialView = { yaw: 0, pitch: -3, fov: 75 };
  for (const h of scenes['lotus-road'].hotspots) h.hideLabel = true;   // no text tags on the road arrows
  for (const h of scenes['lab-junction'].hotspots) h.hideLabel = true;   // no text tag on the road arrow
  scenes['lab-fork'].hotspots.find((h) => h.target === 'parking-road').hideLabel = true;   // no text tag on the road arrow
  scenes.T.hotspots.find((h) => h.target === 'parking-road').hideLabel = true;   // no text tag on the arrow to the bike parking road
  scenes.J.hotspots.find((h) => h.target === 'lt-path').hideLabel = true;   // no text tag on the arrow to the brick path
  scenes['lt-path'].hotspots.find((h) => h.target === 'lawn-path').hideLabel = true;   // no text tag on the arrow to the lawn
  scenes['lawn-path'].hotspots.find((h) => h.target === 'lab-fork').hideLabel = true;   // no text tag on the arrow to the fork
  scenes['cep-path'].hotspots.find((h) => h.target === 'signpost-fork').hideLabel = true;   // no text tag on the arrow to the signpost fork
  scenes['signpost-fork'].hotspots.find((h) => h.target === 'cep-path').hideLabel = true;   // no text tag on the arrow to the CEP Garden Path
  for (const h of scenes['O-inside'].hotspots) h.hideLabel = true;      // no text tag on the way out of the hall
  scenes.G.hotspots.find((h) => h.target === 'cep-court').hideLabel = true;   // no text tag on the arrow at the doors
  for (const h of scenes['cep-court'].hotspots) h.hideLabel = true;      // no text tag on the arrow back to the corridor
  scenes['lotus-path2'].initialView = { yaw: 0, pitch: -3, fov: 78 };
  scenes['lotus-path'].hotspots.find((h) => h.target === 'lotus-path2').hideLabel = true;
  scenes['lotus-path'].hotspots.find((h) => h.target === 'lib-bamboo').hideLabel = true;   // unlabeled arrow along the concrete road past the bamboo
  scenes['lotus-path'].hotspots.find((h) => h.target === 'lotus-lib2').hideLabel = true;   // the arrow back to Library Road (further on) is unlabeled too   // no text tag on the arrow along the path
  scenes.P.hotspots.find((h) => h.target === 'lib-bamboo').hideLabel = true;   // no text tag on the lawn arrow to Bamboo Road
  scenes.placement.hotspots.find((h) => h.target === 'bses-hall').hideLabel = true;   // no text tag on the arrow up the steps
  scenes['hostel-road'].initialView = { yaw: 0, pitch: -3, fov: 80 };
  scenes.L.hotspots.find((h) => h.target === 'hostel-road').hideLabel = true;   // no text tag on the arrow down the road
  scenes.mess.initialView = { yaw: 0, pitch: -3, fov: 80 };
  scenes['canteen-building'].initialView = { yaw: 0, pitch: -3, fov: 80 };
  scenes['canteen-central'].initialView = { yaw: 0, pitch: -3, fov: 80 };
  scenes['sac2-hall'].initialView = { yaw: 0, pitch: -3, fov: 80 };
  scenes.P.hotspots.find((h) => h.target === 'sac2-hall').hideLabel = true;   // no text tag on the arrow along the path to the hall
  scenes['bses-hall'].initialView = { yaw: 0, pitch: -3, fov: 80 };
  scenes.placement.hotspots.find((h) => h.target === 'P').hideLabel = true;   // no text tag on the arrow to SAC-2
  scenes.placement.initialView = { yaw: 0, pitch: -2, fov: 78 };
  scenes['lib-bamboo'].initialView = { yaw: 0, pitch: -3, fov: 78 };
  scenes['lotus-fork'].hotspots.find((h) => h.target === 'lib-bamboo').hideLabel = true;   // no text tag on the arrow down the road
  scenes['lotus-fork'].initialView = { yaw: 0, pitch: -3, fov: 78 };
  scenes['lotus-lib2'].hotspots.find((h) => h.target === 'lotus-fork').hideLabel = true;   // no text tag on the arrow down the road
  scenes['lotus-path'].initialView = { yaw: 0, pitch: -3, fov: 78 };
  scenes['lotus-lib2'].hotspots.find((h) => h.target === 'lotus-path').hideLabel = true;   // no text tag on the arrow to the brick path
  scenes['lotus-lib2'].initialView = { yaw: 0, pitch: -3, fov: 78 };
  scenes['lotus-lib'].hotspots.find((h) => h.target === 'lotus-lib2').hideLabel = true;   // unlabeled arrow along the brick road to Library Road (further on)   // no text tag on the arrow further down the road
  scenes['lotus-front'].initialView = { yaw: 13, pitch: -3, fov: 78 };
  scenes['lotus-lib'].initialView = { yaw: 0, pitch: -3, fov: 78 };
  scenes['lotus-road'].initialView = { yaw: 0, pitch: -3, fov: 78 };
  scenes['library-inside'].initialView = { yaw: 90, pitch: -3, fov: 80 };
  scenes['library-inside'].hotspots[0].hideLabel = true;
  scenes['library-hall'].hotspots.find((h) => h.target === 'library-inside').hideLabel = true;   // no text tag on the arrow into the library
  scenes['library-hall'].initialView = { yaw: 0, pitch: -2, fov: 80 };
  scenes.F.hotspots.find((h) => h.target === 'lotus-lib').hideLabel = true;   // the Library Road arrow has no text tag
  scenes.F.hotspots.find((h) => h.target === 'cep-sign').hideLabel = true;   // Lotus Pond, CEP and Lab arrows replaced by one unlabeled arrow down the brick path
  scenes.F.hotspots.find((h) => h.target === 'library-hall').hideLabel = true;   // no text tag on the arrow into the Resource Centre
  scenes['cep-sign'].initialView = { yaw: 0, pitch: -3, fov: 78 };
  scenes['cep-path'].hotspots.find((h) => h.target === 'cep-sign').hideLabel = true;   // no text tag on the arrow down the path
  scenes['cep-path'].initialView = { yaw: 0, pitch: -3, fov: 78 };
  scenes.G.hotspots.find((h) => h.target === 'cep-path').hideLabel = true;   // no text tag on the garden-path arrow
  scenes['cep-court'].initialView = { yaw: 16, pitch: -3, fov: 80 };
  scenes['cep-inside'].hotspots.find((h) => h.target === 'cep-court').hideLabel = true;   // no text tag on the arrow to the courtyard
  scenes['cep-inside'].initialView = { yaw: 0, pitch: -2, fov: 80 };
  scenes['cep-front'].hotspots.find((h) => h.target === 'cep-inside').hideLabel = true;   // no text tag on the arrow at the doors
  scenes['cep-front'].initialView = { yaw: 9, pitch: 0, fov: 75 };
  scenes.M.hotspots.find((h) => h.target === 'cep-front').label = 'CEP';
  scenes['sac1-court'].initialView = { yaw: 10, pitch: -4, fov: 80 };
  scenes['O-inside'].initialView = { yaw: 0, pitch: -4, fov: 80 };
  scenes.O.initialView = { yaw: 8, pitch: 0, fov: 75 };                 // SAC-1 opens facing the building
  scenes.G.initialView = { yaw: 176, pitch: 0, fov: 75 };               // CEP opens facing the entrance (CEP Block sign, doors straight ahead)
  // outside <-> inside of the lecture theatres (re-aim these at the doors in the editor)
  link('I', 'lt1-inside', -175.8); link('lt1-inside', 'I', 180);
  link('J', 'lt2-inside', 89.1); link('lt2-inside', 'J', 180);
  link('J', 'K', 6.2); link('K', 'J', 180);
  scenes.gate.initialView = { yaw: 162, pitch: 4, fov: 75 };            // opens facing the gate, guard room on the left
  scenes.gate.hotspots.push({
    id: 'gate-info', type: 'info', yaw: 127, pitch: 6,
    title: 'Welcome to DAU', text: 'Look around by dragging. Tap the floor arrows to walk, or open Maps to jump anywhere on campus.',
  });

  return {
    version: 1,
    title: 'DAU Campus Tour',
    mapVersion: 2,
    homeScene: 'gate',
    map: { image: 'assets/campus-map.jpg', aspect: MAP_W / MAP_H },
    scenes,
  };
}
