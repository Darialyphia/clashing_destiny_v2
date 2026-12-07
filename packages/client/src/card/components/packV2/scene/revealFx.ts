import * as THREE from 'three';
import { gsap } from 'gsap';
import { createGodRayTexture } from './textures';

const PILLAR_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PILLAR_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    // a bright core fading to soft edges, brighter at the bottom, with light streaming up
    float core = pow(1.0 - abs(vUv.x - 0.5) * 2.0, 2.2);
    float height = mix(1.0, 0.25, vUv.y) * smoothstep(0.0, 0.08, vUv.y);
    float stream = 0.75 + 0.25 * sin(vUv.y * 22.0 - uTime * 9.0);
    gl_FragColor = vec4(uColor * (1.0 + core), core * height * stream * uOpacity);
  }
`;

const additiveSprite = (map: THREE.Texture) =>
  new THREE.Sprite(
    new THREE.SpriteMaterial({
      map,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0
    })
  );

/**
 * The scene's share of the reveal ladder, played where a card flips:
 * flashes, the light pillar of an epic, the god-rays and embers of a legendary.
 */
export const createRevealFx = (
  scene: THREE.Scene,
  glowTexture: THREE.Texture
) => {
  const group = new THREE.Group();
  scene.add(group);

  // --- flashes: a small pool, so a reveal-all ripple can overlap them ---------------
  const flashes = Array.from({ length: 10 }, () => {
    const sprite = additiveSprite(glowTexture);
    sprite.visible = false;
    group.add(sprite);
    return sprite;
  });
  let nextFlash = 0;

  const flash = (
    position: THREE.Vector3,
    color: THREE.ColorRepresentation,
    size: number,
    duration: number
  ) => {
    const sprite = flashes[nextFlash];
    nextFlash = (nextFlash + 1) % flashes.length;
    gsap.killTweensOf([sprite.scale, sprite.material]);
    sprite.visible = true;
    sprite.position.copy(position);
    sprite.material.color.set(color);
    gsap.fromTo(
      sprite.scale,
      { x: size * 0.2, y: size * 0.2 },
      { x: size, y: size, duration, ease: 'expo.out' }
    );
    gsap.fromTo(
      sprite.material,
      { opacity: 1 },
      {
        opacity: 0,
        duration,
        ease: 'power2.in',
        onComplete: () => {
          sprite.visible = false;
        }
      }
    );
  };

  // --- the light pillar of an epic reveal --------------------------------------------
  const PILLAR_HEIGHT = 16;
  const pillarMaterial = new THREE.ShaderMaterial({
    vertexShader: PILLAR_VERTEX,
    fragmentShader: PILLAR_FRAGMENT,
    uniforms: {
      uColor: { value: new THREE.Color() },
      uOpacity: { value: 0 },
      uTime: { value: 0 }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
  const pillar = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, PILLAR_HEIGHT),
    pillarMaterial
  );
  pillar.visible = false;
  group.add(pillar);

  const lightPillar = (
    position: THREE.Vector3,
    color: THREE.ColorRepresentation
  ) => {
    const uniforms = pillarMaterial.uniforms;
    gsap.killTweensOf([uniforms.uOpacity, pillar.scale]);
    uniforms.uColor.value.set(color);
    // stands on the floor, through the card
    pillar.position.set(position.x, PILLAR_HEIGHT / 2 - 0.5, position.z - 0.3);
    pillar.visible = true;
    gsap.fromTo(
      pillar.scale,
      { x: 0.1 },
      { x: 1, duration: 0.25, ease: 'expo.out' }
    );
    gsap
      .timeline({
        onComplete: () => {
          pillar.visible = false;
        }
      })
      .fromTo(uniforms.uOpacity, { value: 0 }, { value: 1.4, duration: 0.12 })
      .to(uniforms.uOpacity, { value: 0.6, duration: 0.5 })
      .to(uniforms.uOpacity, { value: 0, duration: 0.9, ease: 'power2.in' });
  };

  // --- the god-rays of a legendary reveal --------------------------------------------
  const godRayTexture = createGodRayTexture();
  // a wide ray in the rarity's color, and a narrower, paler one turning the other way
  const rays = [additiveSprite(godRayTexture), additiveSprite(godRayTexture)];
  const RAY_SPINS = [0.08, -0.12];
  rays.forEach(ray => {
    ray.visible = false;
    group.add(ray);
  });

  const godRays = (
    position: THREE.Vector3,
    color: THREE.ColorRepresentation
  ) => {
    rays.forEach((ray, index) => {
      gsap.killTweensOf([ray.scale, ray.material]);
      ray.visible = true;
      ray.position.copy(position).add(new THREE.Vector3(0, 0, -0.4));
      ray.material.color.set(color);
      if (index === 1) ray.material.color.lerp(new THREE.Color('white'), 0.5);
      ray.material.rotation = Math.random() * Math.PI;
      const size = index === 0 ? 9 : 6;
      gsap.fromTo(
        ray.scale,
        { x: size * 0.3, y: size * 0.3 },
        { x: size, y: size, duration: 0.8, ease: 'expo.out' }
      );
      gsap
        .timeline({
          onComplete: () => {
            ray.visible = false;
          }
        })
        .fromTo(ray.material, { opacity: 0 }, { opacity: 0.7, duration: 0.15 })
        .to(ray.material, { opacity: 0.4, duration: 1.2 })
        .to(ray.material, { opacity: 0, duration: 1.4, ease: 'power2.in' });
    });
  };

  // --- embers: drift up from a legendary card long after it flipped ------------------
  const EMBER_COUNT = 160;
  const emberPositions = new Float32Array(EMBER_COUNT * 3);
  const emberColors = new Float32Array(EMBER_COUNT * 3);
  const emberGeometry = new THREE.BufferGeometry();
  emberGeometry.setAttribute(
    'position',
    new THREE.BufferAttribute(emberPositions, 3)
  );
  emberGeometry.setAttribute(
    'color',
    new THREE.BufferAttribute(emberColors, 3)
  );
  const emberMaterial = new THREE.PointsMaterial({
    map: glowTexture,
    size: 0.08,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const emberPoints = new THREE.Points(emberGeometry, emberMaterial);
  emberPoints.frustumCulled = false;
  group.add(emberPoints);
  const embers = Array.from({ length: EMBER_COUNT }, () => ({
    life: 0,
    maxLife: 1,
    seed: 0,
    velocity: new THREE.Vector3(),
    color: new THREE.Color()
  }));
  let nextEmber = 0;
  type EmberSource = {
    position: THREE.Vector3;
    color: THREE.Color;
    remaining: number;
    accumulator: number;
  };
  let emberSources: EmberSource[] = [];

  const spawnEmber = (source: EmberSource) => {
    const index = nextEmber;
    nextEmber = (nextEmber + 1) % EMBER_COUNT;
    const ember = embers[index];
    // from anywhere around the card, which is about 1.5 by 2 world units here
    emberPositions[index * 3] = source.position.x + (Math.random() - 0.5) * 1.6;
    emberPositions[index * 3 + 1] =
      source.position.y + (Math.random() - 0.5) * 2;
    emberPositions[index * 3 + 2] = source.position.z + Math.random() * 0.3;
    ember.velocity.set(
      (Math.random() - 0.5) * 0.2,
      0.35 + Math.random() * 0.5,
      0
    );
    ember.seed = Math.random() * 10;
    ember.maxLife = ember.life = 1.6 + Math.random() * 1.6;
    ember.color.copy(source.color);
  };

  /** Embers rise from around `position` for `duration` seconds. */
  const emitEmbers = (
    position: THREE.Vector3,
    color: THREE.ColorRepresentation,
    duration: number
  ) => {
    emberSources.push({
      position: position.clone(),
      color: new THREE.Color(color),
      remaining: duration,
      accumulator: 0
    });
  };

  const EMBERS_PER_SECOND = 28;

  return {
    flash,
    lightPillar,
    godRays,
    emitEmbers,
    /** Stops every ember source, e.g. when the cards are cleared. */
    stopEmbers() {
      emberSources = [];
    },
    update(time: number, delta: number) {
      pillarMaterial.uniforms.uTime.value = time;
      rays.forEach((ray, index) => {
        if (ray.visible) ray.material.rotation += delta * RAY_SPINS[index];
      });

      emberSources = emberSources.filter(source => {
        source.remaining -= delta;
        source.accumulator += delta * EMBERS_PER_SECOND;
        while (source.accumulator >= 1) {
          source.accumulator -= 1;
          spawnEmber(source);
        }
        return source.remaining > 0;
      });

      embers.forEach((ember, i) => {
        if (ember.life <= 0) {
          emberColors[i * 3] =
            emberColors[i * 3 + 1] =
            emberColors[i * 3 + 2] =
              0;
          return;
        }
        ember.life -= delta;
        emberPositions[i * 3] +=
          (ember.velocity.x + Math.sin(time * 2 + ember.seed) * 0.15) * delta;
        emberPositions[i * 3 + 1] += ember.velocity.y * delta;
        // fade in, flicker, fade out
        const remaining = Math.max(0, ember.life / ember.maxLife);
        const brightness =
          2 *
          Math.min(1, (1 - remaining) * 6) *
          remaining *
          (0.7 + 0.3 * Math.sin(time * 14 + ember.seed));
        emberColors[i * 3] = ember.color.r * brightness;
        emberColors[i * 3 + 1] = ember.color.g * brightness;
        emberColors[i * 3 + 2] = ember.color.b * brightness;
      });
      emberGeometry.attributes.color.needsUpdate = true;
      emberGeometry.attributes.position.needsUpdate = true;
    },
    dispose() {
      gsap.killTweensOf([
        pillarMaterial.uniforms.uOpacity,
        pillar.scale,
        ...flashes.flatMap(sprite => [sprite.scale, sprite.material]),
        ...rays.flatMap(ray => [ray.scale, ray.material])
      ]);
      godRayTexture.dispose();
      pillar.geometry.dispose();
      pillarMaterial.dispose();
      [...flashes, ...rays].forEach(sprite => sprite.material.dispose());
      emberGeometry.dispose();
      emberMaterial.dispose();
      scene.remove(group);
    }
  };
};
