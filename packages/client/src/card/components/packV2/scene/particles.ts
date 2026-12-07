import * as THREE from 'three';

const createPoints = (
  count: number,
  glowTexture: THREE.Texture,
  size: number
) => {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    map: glowTexture,
    size,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { points, positions, colors, geometry, material };
};

/** Motes of energy spiralling into the pack while it charges. */
export const createEnergyField = (glowTexture: THREE.Texture) => {
  const COUNT = 260;
  const { points, positions, colors, geometry, material } = createPoints(
    COUNT,
    glowTexture,
    0.24
  );
  const particles = Array.from({ length: COUNT }, () => ({
    angle: Math.random() * Math.PI * 2,
    radius: 0.6 + Math.random() * 2.4,
    height: (Math.random() - 0.5) * 2.5,
    speed: 0.6 + Math.random()
  }));

  return {
    points,
    update(
      delta: number,
      energy: number,
      color: THREE.Color,
      center: THREE.Vector3
    ) {
      points.visible = energy > 0.01;
      if (!points.visible) return;
      particles.forEach((particle, i) => {
        particle.angle += delta * particle.speed * (1 + energy * 3);
        particle.radius -= delta * particle.speed * (0.4 + energy * 2.2);
        if (particle.radius < 0.15) {
          particle.radius = 1.8 + Math.random() * 1.4;
          particle.height = (Math.random() - 0.5) * 2.5;
        }
        const closeness = particle.radius / 3;
        positions[i * 3] =
          center.x + Math.cos(particle.angle) * particle.radius;
        positions[i * 3 + 1] = center.y + particle.height * closeness;
        positions[i * 3 + 2] =
          center.z + Math.sin(particle.angle) * particle.radius * 0.6;
        // clearly visible from the start, brighter as the charge rises and as they get close to the pack
        const fadeIn = Math.min(1, energy * 5);
        const brightness =
          fadeIn * (0.9 + energy * 1.3) * (1.7 - closeness * 0.8);
        colors[i * 3] = color.r * brightness;
        colors[i * 3 + 1] = color.g * brightness;
        colors[i * 3 + 2] = color.b * brightness;
      });
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    }
  };
};

/** A pool of short-lived sparks thrown outwards, e.g. when the pack tears. */
export const createSparkBurst = (glowTexture: THREE.Texture) => {
  // enough for a legendary foil reveal on top of a reveal-all ripple
  const COUNT = 900;
  const { points, positions, colors, geometry, material } = createPoints(
    COUNT,
    glowTexture,
    0.12
  );
  const sparks = Array.from({ length: COUNT }, () => ({
    velocity: new THREE.Vector3(),
    color: new THREE.Color(),
    life: 0,
    maxLife: 1
  }));
  let next = 0;

  return {
    points,
    emit(center: THREE.Vector3, color: THREE.Color, count: number, speed = 4) {
      for (let i = 0; i < count; i++) {
        const index = next;
        const spark = sparks[index];
        next = (next + 1) % COUNT;
        positions[index * 3] = center.x;
        positions[index * 3 + 1] = center.y;
        positions[index * 3 + 2] = center.z;
        spark.velocity
          .set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5)
          .normalize()
          .multiplyScalar(speed * (0.3 + Math.random() * 0.7));
        spark.color.copy(color).offsetHSL(0, 0, Math.random() * 0.2);
        spark.maxLife = spark.life = 0.6 + Math.random() * 0.8;
      }
    },
    update(delta: number) {
      sparks.forEach((spark, i) => {
        if (spark.life <= 0) {
          colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0;
          return;
        }
        spark.life -= delta;
        spark.velocity.multiplyScalar(Math.exp(-delta * 2));
        spark.velocity.y -= delta * 1.5;
        positions[i * 3] += spark.velocity.x * delta;
        positions[i * 3 + 1] += spark.velocity.y * delta;
        positions[i * 3 + 2] += spark.velocity.z * delta;
        const fade = Math.max(0, spark.life / spark.maxLife);
        colors[i * 3] = spark.color.r * fade * 2;
        colors[i * 3 + 1] = spark.color.g * fade * 2;
        colors[i * 3 + 2] = spark.color.b * fade * 2;
      });
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    }
  };
};
