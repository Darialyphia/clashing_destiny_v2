import { capsule, Cloth } from '../../lib/cloth.mjs';
import { sharpen } from '../../lib/parts.mjs';
import { lit, surface } from '../../lib/renderer.mjs';
import { add, mul, norm, sub, TAU, vlerp } from '../../lib/vectors.mjs';

const PARTS = { cape: 9, coat: 10, tabard: 11 };

// how far the coat and the tabard are pushed in front of the armour under them, so that it never pokes through
const COAT_BIAS = 4.6;
const TABARD_BIAS = 4.8;

const COAT = { columns: 33, rows: 11, petals: 6, turn: 0.84 };
const CAPE = { columns: 9, rows: 17 };
const TABARD = { columns: 3, rows: 9 };

/**
 * Simulation
 */

const waistCenter = k => add(k.pelvis, mul(k.up, 1.2));
// the coat is open at the front
const coatPin = (k, i) => {
  const angle =
    (i / (COAT.columns - 1)) * TAU * COAT.turn + Math.PI * (1 - COAT.turn) + 0.1;
  return add(
    waistCenter(k),
    add(mul(k.hipForward, Math.cos(angle) * 3.7), mul(k.hipRight, Math.sin(angle) * 4.4))
  );
};
const capeSide = i => 1 - (i / (CAPE.columns - 1)) * 2;
const capePin = (k, i) => {
  const angle = capeSide(i) * 1.25;
  return add(
    add(k.neck, mul(k.up, -1.6 - Math.abs(capeSide(i)) * 1.2)),
    add(
      mul(k.chestForward, -Math.cos(angle) * 4.6),
      mul(k.chestRight, Math.sin(angle) * 7.2)
    )
  );
};
const tabardPin = (k, i) =>
  add(
    add(k.pelvis, mul(k.up, 0.8)),
    add(mul(k.hipForward, 4.2), mul(k.hipRight, (i - 1) * 2.1))
  );

export const makeCloth = k => {
  const isTopRow = (_, j) => j === 0;
  const coatPoint = (i, j) => {
    const pin = coatPin(k, i);
    const out = norm(sub(pin, waistCenter(k)));
    return add(pin, add(mul(out, j * 0.98), [0, j * 1.62, 0]));
  };
  const capePoint = (i, j) =>
    add(capePin(k, i), [-j * 1.25, j * 1.65, capeSide(i) * j * 0.5]);
  const tabardPoint = (i, j) =>
    add(tabardPin(k, i), add(mul(k.hipForward, j * 0.3), [0, j * 1.8, 0]));
  return {
    coat: new Cloth(COAT.columns, COAT.rows, coatPoint, isTopRow, {
      ...{ drag: 0.012, bend: 0.22, iterations: 12 }
    }),
    cape: new Cloth(CAPE.columns, CAPE.rows, capePoint, isTopRow, {
      ...{ drag: 0.022, bend: 0.12, iterations: 12 }
    }),
    tabard: new Cloth(TABARD.columns, TABARD.rows, tabardPoint, isTopRow, {
      ...{ drag: 0.012, bend: 0.3, iterations: 10 }
    })
  };
};

/** pulls the coat toward a bell shape: barely when it hangs, strongly when it flares out in a spin (0 to 1) */
const shapeCoat = (coat, k, flare) => {
  const rowLength = 1.9;
  const angle = 0.5 + flare * 0.72;
  const isFlaring = flare > 0.05;
  const strength = isFlaring ? 0.05 + 0.08 * flare : 0.0022;
  for (let j = 1; j < COAT.rows; j++) {
    for (let i = 0; i < COAT.columns; i++) {
      const pin = coatPin(k, i);
      const out = sub(pin, waistCenter(k));
      out[1] = 0;
      const direction = norm(out);
      const spread = Math.sin(angle) * rowLength * j;
      const target = add(pin, [
        direction[0] * spread,
        Math.cos(angle) * rowLength * j,
        direction[2] * spread
      ]);
      const n = j * COAT.columns + i;
      const p = coat.points[n];
      const previous = coat.previous[n];
      for (let axis = 0; axis < 3; axis++) {
        const pull = (target[axis] - p[axis]) * strength;
        p[axis] += pull;
        previous[axis] += pull * (isFlaring ? 0.6 : 0.35);
      }
      // it never folds up over the belt
      const highest = pin[1] + j * 0.6;
      if (p[1] < highest) {
        p[1] = highest;
        previous[1] = highest;
      }
    }
  }
};

export const stepCloth = ({ coat, cape, tabard }, k, wind, { flare = 0 } = {}) => {
  const legs = [k.right, k.left].flatMap(({ hip, knee, foot }) => [
    capsule(hip, knee, 4.2, 3.4),
    capsule(knee, foot, 3.4, 2.6)
  ]);
  const torso = capsule(k.pelvis, k.neck, 4.9, 6);
  const windTimes = strength => (p, n) => mul(wind(p, n), strength);

  coat.step(i => coatPin(k, i), legs, windTimes(0.55));
  shapeCoat(coat, k, flare);
  tabard.step(i => tabardPin(k, i), legs, windTimes(0.4));
  cape.step(i => capePin(k, i), [torso, ...legs], wind);
};

/**
 * Drawing
 */

// how low the hem goes across the cloth: 1 at the tips, less between them
const coatHem = u => {
  const fromTip = Math.abs(((u * COAT.petals) % 1) * 2 - 1);
  return 1 - 0.3 * Math.pow(fromTip, 1.3);
};
const capeHem = u => {
  const fromTip = Math.abs(((u * 3 + 0.1) % 1) * 2 - 1);
  return 1 - 0.24 * Math.pow(fromTip, 1.2);
};
// 1 would wrap around to the first tip
const LAST = 0.9999;

/** the cloth between its points: at(u, v) */
const sample = (vertices, columns, rows) => (u, v) => {
  const x = Math.max(0, Math.min(columns - 1.001, u * (columns - 1)));
  const y = Math.max(0, Math.min(rows - 1.001, v * (rows - 1)));
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const at = (column, row) => vertices[row * columns + column];
  const mix = key =>
    vlerp(
      vlerp(at(i, j)[key], at(i + 1, j)[key], x - i),
      vlerp(at(i, j + 1)[key], at(i + 1, j + 1)[key], x - i),
      y - j
    );
  return { p: mix('p'), n: mix('n') };
};

const towardViewer = n => (n[2] < 0 ? mul(n, -1) : n);
const trimLine = (scene, points, light, options) =>
  scene.lines.push({
    ...options,
    pts: points.map(({ p, n }) => ({ p, t: lit(towardViewer(n)) + light(n) }))
  });

const drawCape = (scene, cape) => {
  const at = sample(cape.vertices(), CAPE.columns, CAPE.rows);
  // finer than the simulation, so the folds stay smooth
  const columns = 25;
  const rows = 34;
  const vertices = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const u = [i / (columns - 1), j / (rows - 1)];
      vertices.push({ ...at(...u), u });
    }
  }
  surface(scene.buffer, vertices, columns, rows, PARTS.cape, ([u, v], n) => {
    if (v > capeHem(Math.min(LAST, u))) return null;
    const fold = 0.12 * Math.cos(u * TAU * 3.2) * (0.4 + v);
    const side = n[2] < 0 ? 0.05 : -0.06;
    return ['cape', sharpen(lit(towardViewer(n)) + fold) + side - (1 - v) * 0.2];
  });

  const hem = Array.from({ length: 49 }, (_, i) => {
    const u = Math.min(LAST, i / 48);
    return at(u, capeHem(u));
  });
  trimLine(scene, hem, () => 0.2, { tol: 1.5, m: 'trim' });
  for (const u of [0, LAST]) {
    const edge = Array.from({ length: 16 }, (_, j) => at(u, (j / 15) * capeHem(u)));
    trimLine(scene, edge, () => 0.12, { tol: 1.2, m: 'trim' });
  }
};

const drawCoat = (scene, coat) => {
  const { columns, rows, petals } = COAT;
  const vertices = coat.vertices();
  const at = sample(vertices, columns, rows);
  surface(scene.buffer, vertices, columns, rows, PARTS.coat, ([u, v], n) => {
    if (v > coatHem(Math.min(LAST, u))) return null;
    const light = lit(towardViewer(n));
    const isLining = n[2] > 0;
    if (isLining) return ['capeIn', light - 0.12 - (1 - v) * 0.3];
    // each panel goes from light to shadow, with a crease in its middle
    const across = (u * petals) % 1;
    const crease = across > 0.4 && across < 0.56 ? -0.16 : 0;
    const tone = 0.4 + (light - 0.5) * 0.75 + 0.3 * (0.5 - across) + crease;
    return ['coat', tone - (1 - v) * 0.14 + (v > 0.62 ? 0.08 : 0), COAT_BIAS];
  });

  const liningShade = n => (n[2] <= 0 ? 0 : -0.22);
  const hem = Array.from({ length: petals * 8 + 1 }, (_, i) => {
    const u = Math.min(LAST, i / (petals * 8));
    return at(u, coatHem(u));
  });
  const tol = COAT_BIAS + 1;
  trimLine(scene, hem, n => 0.04 + liningShade(n), { tol: tol + 0.5, m: 'trim' });
  for (let seam = 0; seam <= petals; seam++) {
    const u = Math.min(LAST, seam / petals);
    const points = [0.12, 0.25, 0.4, 0.55, 0.7].map(v => at(u, v));
    trimLine(scene, points, n => -0.1 + liningShade(n) * 2, {
      ...{ inside: true, tol, m: 'trim' }
    });
  }
};

const drawTabard = (scene, tabard) => {
  const { columns, rows } = TABARD;
  const vertices = tabard.vertices();
  surface(scene.buffer, vertices, columns, rows, PARTS.tabard, ([u, v], n) => {
    const fromMiddle = Math.abs(u * 2 - 1);
    if (v > 1 - 0.16 * fromMiddle) return null;
    const isRune = fromMiddle * 3 + Math.abs(v - 0.52) * 9 < 1.25;
    if (isRune) return ['rune', 0.9, TABARD_BIAS];
    return ['white', lit(towardViewer(n)) - 0.06 - (1 - v) * 0.12, TABARD_BIAS];
  });
  const tol = TABARD_BIAS + 1;
  for (const i of [0, 2]) {
    const edge = Array.from({ length: rows - 1 }, (_, j) => vertices[j * columns + i]);
    trimLine(scene, edge, () => (i ? -0.1 : 0), { tol });
  }
  const tip = [21, 25, 23].map(n => ({ p: vertices[n].p, t: 0.7 }));
  scene.lines.push({ pts: tip, tol });
};

export const drawCloth = (scene, { cape, coat, tabard }) => {
  drawCape(scene, cape);
  drawCoat(scene, coat);
  drawTabard(scene, tabard);
};
