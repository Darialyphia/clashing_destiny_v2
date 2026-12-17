<script setup lang="ts">
import {
  useElementSize,
  usePreferredReducedMotion,
  useRafFn
} from '@vueuse/core';
import { clamp } from 'lodash-es';
import { FRAGMENT_SHADER, VERTEX_SHADER } from './magicCircleShader';

/** What the carousel tells the circle every frame. Not reactive: it changes every frame. */
export type MagicCircleState = {
  // how far the ring has turned, in radians
  rotation: number;
  // angle between two decks, in radians
  step: number;
  // 0 when the ring stands still, 1 when it turns fast
  energy: number;
  // performance.now() of the last selection, and of the last time a deck came to the front
  pulseAt: number;
  focusAt: number;
  // performance.now() of when the circle starts lighting up, Infinity until then
  introAt: number;
};

const { state, deckRadius } = defineProps<{
  state: MagicCircleState;
  // radius where the decks stand, 1 being the edge of the circle
  deckRadius: number;
}>();

// the circle is seen at a grazing angle, it does not need the full resolution
const MAX_RESOLUTION = 1600;
const RESOLUTION_SCALE = 0.85;
// yellow-4 and a light cyan
const GOLD = [1, 0.79, 0.32];
const CYAN = [0.38, 0.86, 1];

const canvas = useTemplateRef('canvas');
const { width } = useElementSize(canvas);
const reducedMotion = usePreferredReducedMotion();
const isSupported = ref(true);

let gl: WebGLRenderingContext | null = null;
let uniforms: Record<string, WebGLUniformLocation | null> = {};

const compile = (
  context: WebGLRenderingContext,
  type: number,
  source: string
) => {
  const shader = context.createShader(type)!;
  context.shaderSource(shader, source);
  context.compileShader(shader);
  if (!context.getShaderParameter(shader, context.COMPILE_STATUS)) {
    console.error(
      '[MagicCircle] shader error',
      context.getShaderInfoLog(shader)
    );
    return null;
  }
  return shader;
};

const setup = (el: HTMLCanvasElement) => {
  const context = el.getContext('webgl', {
    premultipliedAlpha: true,
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    // without a real GPU, the CSS floor is enough
    failIfMajorPerformanceCaveat: true
  });
  if (!context) return false;

  const vertex = compile(context, context.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compile(context, context.FRAGMENT_SHADER, FRAGMENT_SHADER);
  if (!vertex || !fragment) return false;

  const program = context.createProgram()!;
  context.attachShader(program, vertex);
  context.attachShader(program, fragment);
  context.linkProgram(program);
  if (!context.getProgramParameter(program, context.LINK_STATUS)) return false;
  context.useProgram(program);

  const buffer = context.createBuffer();
  context.bindBuffer(context.ARRAY_BUFFER, buffer);
  context.bufferData(
    context.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    context.STATIC_DRAW
  );
  const position = context.getAttribLocation(program, 'aPosition');
  context.enableVertexAttribArray(position);
  context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0);

  uniforms = Object.fromEntries(
    [
      'uTime',
      'uRotation',
      'uStep',
      'uDeckRadius',
      'uEnergy',
      'uPulse',
      'uFocus',
      'uIntro',
      'uGold',
      'uCyan'
    ].map(name => [name, context.getUniformLocation(program, name)])
  );
  context.uniform3fv(uniforms.uGold, GOLD);
  context.uniform3fv(uniforms.uCyan, CYAN);
  gl = context;
  return true;
};

onMounted(() => {
  if (!canvas.value || !setup(canvas.value)) isSupported.value = false;
});

onBeforeUnmount(() => {
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  gl = null;
});

const resize = () => {
  if (!gl || !canvas.value) return;
  const size = Math.round(
    Math.min(
      width.value * Math.min(window.devicePixelRatio, 2) * RESOLUTION_SCALE,
      MAX_RESOLUTION
    )
  );
  if (size <= 0 || canvas.value.width === size) return;
  canvas.value.width = size;
  canvas.value.height = size;
  gl.viewport(0, 0, size, size);
};

useRafFn(() => {
  if (!gl) return;
  resize();
  const now = performance.now();
  const isStill = reducedMotion.value === 'reduce';
  gl.uniform1f(uniforms.uTime, isStill ? 20 : now / 1000);
  gl.uniform1f(uniforms.uRotation, state.rotation);
  gl.uniform1f(uniforms.uStep, state.step);
  gl.uniform1f(uniforms.uDeckRadius, deckRadius);
  gl.uniform1f(uniforms.uEnergy, isStill ? 0 : state.energy);
  gl.uniform1f(uniforms.uPulse, isStill ? 99 : (now - state.pulseAt) / 1000);
  gl.uniform1f(uniforms.uFocus, isStill ? 99 : (now - state.focusAt) / 1000);
  gl.uniform1f(
    uniforms.uIntro,
    isStill ? 99 : clamp((now - state.introAt) / 1000, -1, 99)
  );
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
});
</script>

<template>
  <canvas v-if="isSupported" ref="canvas" class="magic-circle" />
  <div v-else class="magic-circle fallback" />
</template>

<style scoped lang="postcss">
.magic-circle {
  display: block;
  width: 100%;
  height: 100%;
}

.fallback {
  border-radius: 50%;
  background: radial-gradient(
    closest-side,
    hsl(0 0% 0% / 0.35),
    hsl(0 0% 0% / 0.2) 85%,
    hsl(var(--color-primary-hsl) / 0.25) 97%,
    transparent
  );
}
</style>
