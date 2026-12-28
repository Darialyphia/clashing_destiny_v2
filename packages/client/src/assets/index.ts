export const rawAssets = import.meta.glob('./**/*.{png,jpg,webp}', {
  eager: true,
  query: 'url'
}) as Record<string, { default: string }>;

export const rawSoundAssets = import.meta.glob('./**/*.{mp3,ogg,m4a}', {
  eager: true,
  query: 'url'
}) as Record<string, { default: string }>;
export class Asset {
  constructor(public path: string) {}

  get css() {
    return `url(${this.path})`;
  }
}

export const assets: Record<string, Asset> = {};
for (const [path, url] of Object.entries(rawAssets)) {
  const cleanedPath = path
    .replace('.png', '')
    .replace('.jpg', '')
    .replace('./', '');

  assets[cleanedPath] = new Asset(url.default);
}

for (const [path, url] of Object.entries(rawSoundAssets)) {
  const cleanedPath = path
    .replace('.mp3', '')
    .replace('.ogg', '')
    .replace('.m4a', '')
    .replace('./', '');

  assets[cleanedPath] = new Asset(url.default);
}

export const preloadImage = (path: string) => {
  const img = new Image();
  img.src = assets[path].path;

  return new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = err => reject(err);
  });
};

export const preloadSound = (path: string) => {
  const audio = new Audio();
  audio.src = assets[path].path;

  return new Promise<void>((resolve, reject) => {
    audio.oncanplaythrough = () => resolve();
    audio.onerror = err => reject(err);
  });
};

interface AsepriteFrame {
  filename: string;
  frame: { x: number; y: number; w: number; h: number };
  duration: number;
  sourceSize: { w: number; h: number };
}

interface AsepriteJson {
  frames: AsepriteFrame[];
  meta: {
    app: string;
    version: string;
    image: string;
    format: string;
    size: { w: number; h: number };
    scale: string;
    frameTags?: { name: string; from: number; to: number }[];
  };
}

type SpriteAnimations = Record<
  string,
  { startFrame: number; endFrame: number; frameDuration: number }
>;

export type SpriteData = {
  id: string;
  frameSize: { w: number; h: number };
  sheetSize: { w: number; h: number };
  frameDuration: number;
  /** where each frame is in the sheet: the ones of a packed sheet aren't in a row, and can have their own size */
  frames: { x: number; y: number; w: number; h: number }[];
  animations: SpriteAnimations;
};

/** Reads the names from the frames themselves ("attack-0" is of "attack"), for the sheets exported without tags. */
const readAnimationsFromFilenames = (frames: AsepriteFrame[]) => {
  const animations: SpriteAnimations = {};
  let current: string | null = null;
  frames.forEach((frame, index) => {
    const name = frame.filename.match(/^(.+)-\d+$/)?.[1] ?? 'default';
    if (name !== current) {
      current = name;
      animations[name] = {
        startFrame: index,
        endFrame: index,
        frameDuration: frame.duration
      };
    }
    animations[name].endFrame = index;
  });
  return animations;
};

const readAnimations = ({ frames, meta }: AsepriteJson): SpriteAnimations => {
  if (!meta.frameTags?.length) return readAnimationsFromFilenames(frames);
  return Object.fromEntries(
    meta.frameTags.map(({ name, from, to }) => [
      name,
      {
        startFrame: from,
        endFrame: to,
        frameDuration: frames[from].duration
      }
    ])
  );
};

export const rawSprites = import.meta.glob('./**/*.json', {
  eager: true
}) as Record<string, { default: AsepriteJson }>;
export const sprites: Record<string, SpriteData> = {};
for (const [path, data] of Object.entries(rawSprites)) {
  const cleanedPath = path.replace('.json', '').replace('./', '');
  const json = data.default;
  const spriteId = cleanedPath;

  if (!Array.isArray(json.frames)) {
    console.warn(`Sprite JSON file ${path} has no frames array.`);
    continue;
  }

  // Extract common data from the first frame
  const firstFrame = json.frames[0];

  sprites[spriteId] = {
    id: spriteId,
    frameSize: {
      w: firstFrame?.sourceSize.w ?? 0,
      h: firstFrame?.sourceSize.h ?? 0
    },
    sheetSize: { w: json.meta.size.w, h: json.meta.size.h },
    frameDuration: firstFrame?.duration ?? 0,
    frames: json.frames.map(({ frame }) => frame),
    animations: readAnimations(json)
  };
}
