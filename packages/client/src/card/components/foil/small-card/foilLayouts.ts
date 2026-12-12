/** A rectangle on a card, in art pixels: the grid its frame is drawn on. */
export type Rect = { x: number; y: number; w: number; h: number };

/** What the crystal foil needs to know about the drawing of a card frame, in art pixels. */
export type FoilLayout = {
  size: { w: number; h: number };
  /** where the sprite stands: the rays and the surges come from there */
  heart: { x: number; y: number };
  /** a crossing of the argyle painted on the frame: the gems are cut on it */
  lattice: { x: number; y: number };
  /** the banner the argyle is on, which ends in a point from its shoulder down */
  banner: { left: number; right: number; top: number; shoulder: number };
  /** 0..1: how much the crystal shines. The less it does, the more the sprite stands out on it. */
  brilliance: number;
  /** seconds between two bolts striking the sprite, when there is lightning around it */
  strikePeriod: number;
  /** how far from the middle of the sprite its lightning can go */
  reach: number;
  /** the text of the card, the foil is calmer behind it */
  text?: Rect;
  /** the back plate overflows the card, for what leaks out of it */
  backPlate: Rect;
};

export const SMALL_CARD_LAYOUT: FoilLayout = {
  size: { w: 97, h: 81 },
  heart: { x: 48.5, y: 38.5 },
  lattice: { x: 25, y: 30 },
  banner: { left: 15, right: 82, top: 7, shoulder: 53 },
  brilliance: 1,
  // there can be a dozen of them on the board, they must not all be struck at once
  strikePeriod: 9,
  // and the stats of the cards around it must stay readable
  reach: 45,
  backPlate: { x: -28, y: -40, w: 153, h: 145 }
};

export const CARD_LAYOUT: FoilLayout = {
  size: { w: 127, h: 184 },
  heart: { x: 63.5, y: 48 },
  lattice: { x: 39, y: 12 },
  banner: { left: 25, right: 102, top: 6, shoulder: 69 },
  // the sprite is smaller on this card: the crystal must not compete with it
  brilliance: 0.45,
  strikePeriod: 4.6,
  reach: 80,
  text: { x: 8, y: 108, w: 111, h: 68 },
  backPlate: { x: -24, y: -32, w: 175, h: 240 }
};
