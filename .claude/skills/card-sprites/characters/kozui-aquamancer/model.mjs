/** Kozui, Aquamancer: a slender water mage in an azure suit, the stream he controls flowing around him */
import { drawBody, drawHead } from './body.mjs';
import { makeHair, stepHair } from './hair.mjs';
import { BASE, skeleton } from './skeleton.mjs';

// the pose is in canvas pixels: only its ground has to be put where the renderer expects it
export const FLOOR = 115;
const view = { x: 0, y: 0, zoom: 1 };

const draw = (scene, k, cloth, _pose, { hasBody = true } = {}) => {
  scene.buffer.floor = FLOOR;
  if (!hasBody) return;
  drawBody(scene, k);
  drawHead(scene, k, cloth);
};

// only his hair hangs: the stream does the rest of the flowing, see stream.mjs
export const model = {
  ...{ BASE, view, skeleton, draw },
  makeCloth: makeHair,
  stepCloth: stepHair
};
