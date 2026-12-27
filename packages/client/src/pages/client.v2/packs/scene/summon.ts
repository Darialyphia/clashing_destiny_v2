import * as THREE from 'three';
import { gsap } from 'gsap';
import { assets, sprites } from '@/assets';

/** how tall it stands, in the units of the scene */
const HEIGHT = 2.9;
/** how high it can leap when it attacks, and still be seen */
const REACH = 3.5;
const PIXEL = { min: 0.036, max: 0.062 };

type Playing = { name: string; onEnd: () => void; onHit?: () => void };

/** decoded, so that drawing it takes no time */
const loadImage = async (src: string) => {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
};

/** The minion of a legendary card in the flesh, or the art of a spell: a sprite that stands in the scene. */
export const createSummon = (scene: THREE.Scene) => {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;

  // white is added over the sprite: it arrives and leaves as pure light
  const uWhite = { value: 0 };
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    color: '#e6e6e6',
    transparent: true,
    alphaTest: 0.4,
    fog: false
  });
  material.onBeforeCompile = shader => {
    shader.uniforms.uWhite = uWhite;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float uWhite;\nvoid main() {')
      .replace(
        '#include <opaque_fragment>',
        'outgoingLight = mix(outgoingLight, vec3(6.0), uWhite);\n#include <opaque_fragment>'
      );
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.visible = false;
  mesh.renderOrder = 5;
  const group = new THREE.Group();
  group.add(mesh);
  scene.add(group);

  let preloaded: { key: string; image: Promise<HTMLImageElement> } | null =
    null;
  const imageOf = (key: string) =>
    preloaded?.key === key ? preloaded.image : loadImage(assets[key].path);

  let sheet: (typeof sprites)[string] | null = null;
  let image: HTMLImageElement | null = null;
  let playing: Playing | null = null;
  let frame = 0;
  let elapsed = 0;
  let drawn = -1;
  let floats = false;
  let ground = 0;
  let time = 0;

  const animation = () => {
    const { animations } = sheet!;
    return (
      (playing && animations[playing.name]) ??
      animations.breathing ??
      animations.active ??
      animations.idle ??
      Object.values(animations)[0]
    );
  };
  const draw = (index: number) => {
    if (!sheet || !image || drawn === index) return;
    const { w, h } = sheet.frameSize;
    context.clearRect(0, 0, w, h);
    context.drawImage(image, index * w, 0, w, h, 0, 0, w, h);
    texture.needsUpdate = true;
    drawn = index;
  };

  /** the frame is mostly empty: where something is drawn in it */
  const boundsOf = (index: number) => {
    draw(index);
    const { width: w, height: h } = canvas;
    const { data } = context.getImageData(0, 0, w, h);
    const bounds = { left: w, right: 0, top: h, bottom: 0 };
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 100) continue;
      const x = ((i - 3) / 4) % w;
      const y = Math.floor((i - 3) / 4 / w);
      bounds.left = Math.min(bounds.left, x);
      bounds.right = Math.max(bounds.right, x);
      bounds.top = Math.min(bounds.top, y);
      bounds.bottom = Math.max(bounds.bottom, y);
    }
    return bounds;
  };
  /** it stands on the ground, in the middle, as big as its leaps allow */
  const fit = () => {
    const { attack } = sheet!.animations;
    let { top } = boundsOf(animation().startFrame);
    if (attack) {
      for (let i = attack.startFrame; i <= attack.endFrame; i++) {
        top = Math.min(top, boundsOf(i).top);
      }
    }
    // last, so that it is what the canvas shows
    const stance = boundsOf(animation().startFrame);
    const height = Math.max(1, stance.bottom - stance.top + 1);
    const pixel = Math.min(
      THREE.MathUtils.clamp(HEIGHT / height, PIXEL.min, PIXEL.max),
      REACH / Math.max(1, stance.bottom - top + 1)
    );
    const { width: w, height: h } = canvas;
    ground = (stance.bottom + 1 - h / 2) * pixel;
    mesh.scale.set(w * pixel, h * pixel, 1);
    mesh.position.set(
      (w / 2 - (stance.left + stance.right + 1) / 2) * pixel,
      ground,
      0
    );
    return height * pixel;
  };

  return {
    group,
    preload(key: string) {
      if (sprites[key] && assets[key]) preloaded = { key, image: imageOf(key) };
    },
    /** loads a sprite sheet. Resolves with how tall it stands, or null without one */
    async load(key: string) {
      const found = sprites[key];
      if (!found || !assets[key]) return null;
      const next = await imageOf(key);
      sheet = found;
      image = next;
      playing = null;
      frame = 0;
      drawn = -1;
      // a texture keeps the size it was first given
      texture.dispose();
      canvas.width = sheet.frameSize.w;
      canvas.height = sheet.frameSize.h;
      return fit();
    },
    /** appears, as light first */
    show(at: THREE.Vector3, isFloating: boolean) {
      gsap.killTweensOf([group.position, group.scale, uWhite, material]);
      floats = isFloating;
      group.position.copy(at);
      group.scale.setScalar(1);
      material.opacity = 1;
      uWhite.value = 1;
      mesh.visible = true;
    },
    setWhite(amount: number, duration: number) {
      gsap.to(uWhite, { value: amount, duration, ease: 'power2.out' });
    },
    /** lands on the altar */
    land() {
      gsap.fromTo(
        group.scale,
        { x: 1.25, y: 0.7 },
        { x: 1, y: 1, duration: 0.7, ease: 'elastic.out(1.1, 0.4)' }
      );
    },
    play(name: string, onHit?: () => void) {
      if (!sheet?.animations[name]) {
        onHit?.();
        return Promise.resolve();
      }
      return new Promise<void>(resolve => {
        playing?.onEnd();
        playing = { name, onEnd: resolve, onHit };
        frame = 0;
        elapsed = 0;
      });
    },
    /** turns back into light, and flies away */
    async leave(to: THREE.Vector3, duration: number) {
      floats = false;
      gsap.to(uWhite, { value: 1, duration: duration * 0.4 });
      gsap.to(group.scale, {
        x: 0.12,
        y: 0.12,
        duration,
        ease: 'power3.in'
      });
      await gsap.to(group.position, {
        x: to.x,
        y: to.y,
        z: to.z,
        duration,
        ease: 'power3.in'
      });
      mesh.visible = false;
    },
    hide() {
      playing?.onEnd();
      playing = null;
      mesh.visible = false;
    },
    update(delta: number) {
      if (!mesh.visible || !sheet) return;
      time += delta;
      mesh.position.y = ground + (floats ? Math.sin(time * 1.8) * 0.08 : 0);
      const { startFrame, endFrame, frameDuration } = animation();
      const length = endFrame - startFrame + 1;
      elapsed += delta * 1000;
      while (elapsed >= frameDuration) {
        elapsed -= frameDuration;
        frame++;
        if (playing && frame === Math.floor(length * 0.45)) playing.onHit?.();
        if (frame >= length) {
          frame = 0;
          const ended = playing;
          playing = null;
          ended?.onEnd();
          if (ended) return;
        }
      }
      draw(startFrame + (frame % length));
    },
    dispose() {
      gsap.killTweensOf([group.position, group.scale, uWhite, material]);
      playing?.onEnd();
      mesh.geometry.dispose();
      material.dispose();
      texture.dispose();
    }
  };
};
