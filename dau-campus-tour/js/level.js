// Horizon levelling for the 360° photos. The photo files are not edited: the viewer tilts each photo's sphere.
// Each pair [a, b] is the direction of real-world "up" inside the photo, as (a, 1, b) with x = right, y = up and
// z = towards the middle of the picture. Measured from vertical edges with tools/tilt.swift (Nov 27).
// The camera leans by about 2.7 degrees in the same way in every shot, so photos that are mostly trees (where the
// measurement is unreliable) use the typical value.
const TYPICAL = [-0.0370, -0.0284];
const MEASURED = {
  'B': [-0.0369, -0.0360],
  'C': [-0.0395, -0.0268],
  'H': [-0.0387, -0.0158],
  'J': [-0.0269, -0.0206],
  'K': [-0.0343, -0.0461],
  'L': [-0.0345, -0.0321],
  'O': [-0.0370, -0.0206],
  'bses-hall': [-0.0421, -0.0303],
  'canteen-building': [-0.0399, -0.0291],
  'canteen-central': [-0.0373, -0.0281],
  'cep-inside': [-0.0386, -0.0243],
  'gate': [-0.0374, -0.0274],
  'library-hall': [-0.0317, -0.0208],
  'library-inside': [-0.0357, -0.0309],
  'lt2-inside': [-0.0460, -0.0435],
  'mess': [-0.0459, -0.0368],
  'new-boys-hostel': [-0.0331, -0.0257],
  'placement': [-0.0290, -0.0288],
  'sac2-hall': [-0.0366, -0.0266],
};

// "up" for a built-in photo such as 'panos/gate.jpg'; null for uploaded or outside images (left as they are)
export function photoUp(image) {
  const m = /^\/?panos\/(.+)\.jpg$/.exec(image || '');
  return m ? MEASURED[m[1]] || TYPICAL : null;
}
