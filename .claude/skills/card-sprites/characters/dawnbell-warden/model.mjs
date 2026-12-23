/** Dawnbell Warden: a hooded, masked keeper in layered gold plate, swinging a great bell on a chain */
import { hash } from '../../lib/vectors.mjs';
import { drawBody, drawHalo, drawHead } from './body.mjs';
import { drawCloth, makeCloth, stepCloth } from './garments.mjs';
import { drawFlail, drawShield, isBellPart } from './gear.mjs';
import { BASE, skeleton } from './skeleton.mjs';

// the parts from this one on are not worn: they don't crumble with the body
const FIRST_LOOSE_PART = 30;

/**
 * turns the body and the bell to dust from the top down, each to its own height: null leaves it whole
 * call it before anything is drawn
 */
export const turnToDust = (scene, { body = null, bell = null }) => {
  scene.dust = { body, bell };
  scene.buffer.dissolveHeight = part => {
    if (isBellPart(part)) return bell;
    return part < FIRST_LOOSE_PART ? body : null;
  };
};

/** line art and stamps are drawn after the shapes: they have to be cut separately */
const crumbleDetails = (scene, { body, bell }) => {
  const isBelow = (line, height) => line.pts.every(({ p }) => p[1] > height);
  scene.lines = scene.lines.filter(line =>
    line.isBell ? bell == null || isBelow(line, bell + 4) : isBelow(line, body + 5)
  );
  for (const stamp of scene.stamps.filter(({ isHead }) => isHead)) {
    stamp.rows = stamp.rows.map((row, j) =>
      [...row]
        .map((letter, i) => {
          if (letter === '.') return letter;
          const edge = stamp.y + j + (hash(i >> 1, j >> 1) - 0.5) * 7;
          if (edge < body) return '.';
          if (edge < body + 4) return hash(i, j) > 0.5 ? 'E' : 'G';
          return letter;
        })
        .join('')
    );
  }
};

/** what is drawn, and how the bell looks (see drawBell) */
const draw = (
  scene,
  k,
  cloth,
  _pose,
  { hasBody = true, hasShield = true, hasFlail = true, hasHead = true, ...bell } = {}
) => {
  if (hasBody) {
    drawHalo(scene, k);
    drawBody(scene, k);
    drawCloth(scene, cloth, k);
  }
  if (hasShield) drawShield(scene, k);
  if (hasFlail) drawFlail(scene, k, bell);
  if (hasHead) drawHead(scene, k);
  if (scene.dust?.body != null) crumbleDetails(scene, scene.dust);
};

// the size and position the user gave it: 111 pixels for 130 units
const ZOOM = 111 / 130;
const view = { x: 13 + 15 * ZOOM, y: 19 + 31 * ZOOM, zoom: ZOOM };

export const model = { BASE, view, skeleton, makeCloth, stepCloth, draw };
