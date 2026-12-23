/**
 * Colors, one letter each: frames are strings of these letters, '.' is transparent
 * the letters are taken from the Lyonar sprites. A new faction adds its own colors here
 */
export const PALETTE = {
  '#': '000000',
  // white to lavender: armour rims, mantles
  W: 'FCFCFC',
  w: 'C3CBDB',
  v: 'A096D1',
  u: '8173A8',
  // gold to purple: plates
  Y: 'FCE945',
  T: 'D19C60',
  B: '966264',
  D: '5D3555',
  P: '45064B',
  k: '2E212D',
  K: '0A0B0F',
  // azure to indigo: cloth
  C: '7BD5F3',
  U: '6C88FF',
  I: '6440D8',
  N: '1F2E8E',
  // ivory: weapons and smears
  E: 'FFF3A4',
  G: 'E8C583',
  O: 'B09066'
};

/** a material's colors for each light level, from the brightest to the darkest */
export const RAMPS = {
  gold: 'YYTBD',
  goldD: 'TTBDP',
  under: 'NNPPk',
  coat: 'UUINN',
  shield: 'UUINP',
  cape: 'CUUIN',
  vest: 'INNDP',
  capeIn: 'INNPP',
  mantle: 'WWwvu',
  white: 'WWwvu',
  trim: 'YYTTB',
  trimD: 'YTTBD',
  rim: 'WWWwv',
  rimD: 'wwvuD',
  rimT: 'WWYTB',
  bell: 'WEGOB',
  bellD: 'EGOBD',
  bellIn: 'EYTBD',
  band: 'WYTBD',
  rune: 'CCCUU',
  haft: 'wvuND',
  link: 'WYTBB',
  eye: 'CCCCU',
  sand: 'WEEGO',
  glow: 'WEGOB',
  // effects are flat: the same color at every light level, named fx + the color's letter
  fxW: 'WWWWW',
  fxE: 'EEEEE',
  fxG: 'GGGGG',
  fxO: 'OOOOO',
  fxB: 'BBBBB',
  fxD: 'DDDDD',
  fxC: 'CCCCC',
  fxU: 'UUUUU',
  fxI: 'IIIII',
  fxN: 'NNNNN'
};

/** materials that win a pixel over their neighbours even when they cover less of it */
export const COVERAGE_WEIGHTS = { eye: 3, rune: 1.6, link: 1.5, rim: 1.4 };

/** light added to a whole material: darkens the ones that would otherwise read as flat */
export const TONE_OFFSETS = {
  gold: -0.11,
  goldD: -0.08,
  bell: -0.1,
  coat: -0.02,
  cape: 0.02,
  mantle: -0.05,
  band: -0.04
};

export const toRgb = letter =>
  [0, 2, 4].map(i => parseInt(PALETTE[letter].slice(i, i + 2), 16));
