<script setup lang="ts">
/**
 * An SVG filter that burns an element away: noise eats it from its thinnest parts,
 * with a glowing rim where it is about to vanish. Apply it with `filter: url(#id)`
 * and drive `progress` from 0 (whole) to 1 (gone), e.g. with useBurnDissolve.
 */
const {
  id,
  progress,
  noiseFrequency = 0.035,
  seed = 4,
  edgeColor = '#ffd27a',
  region = 10
} = defineProps<{
  id: string;
  progress: number;
  /** the noise's base frequency: higher for a smaller element, so the holes keep their size relative to it */
  noiseFrequency?: number;
  seed?: number;
  edgeColor?: string;
  /** how far the filter reaches past the element's box on each side, in % of its size: content overflowing past it is cut */
  region?: number;
}>();

// the noise sits around 0.25 to 0.75: sweep the threshold just past both ends
const threshold = computed(() => 0.15 + progress * 0.75);
const SHARPNESS = 14;
const EDGE_WIDTH = 0.07;
</script>

<template>
  <svg class="dissolve-filter" aria-hidden="true">
    <filter
      :id="id"
      :x="`${-region}%`"
      :y="`${-region}%`"
      :width="`${100 + region * 2}%`"
      :height="`${100 + region * 2}%`"
    >
      <feTurbulence
        type="fractalNoise"
        :baseFrequency="noiseFrequency"
        numOctaves="3"
        :seed="seed"
        result="noise"
      />
      <!-- the noise's red channel becomes the alpha the threshold cuts -->
      <feColorMatrix
        in="noise"
        type="matrix"
        values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0"
        result="field"
      />
      <feComponentTransfer in="field" result="kept">
        <feFuncA
          type="linear"
          :slope="SHARPNESS"
          :intercept="-SHARPNESS * threshold"
        />
      </feComponentTransfer>
      <feComponentTransfer in="field" result="edge">
        <feFuncA
          type="linear"
          :slope="SHARPNESS"
          :intercept="-SHARPNESS * (threshold - EDGE_WIDTH)"
        />
      </feComponentTransfer>
      <feComposite in="SourceGraphic" in2="kept" operator="in" result="kept-source" />
      <!-- a burning rim where the element is about to vanish -->
      <feFlood :flood-color="edgeColor" result="ember" />
      <feComposite in="ember" in2="edge" operator="in" result="glow" />
      <feComposite in="glow" in2="kept" operator="out" result="rim" />
      <feComposite in="rim" in2="SourceAlpha" operator="in" result="burning" />
      <feMerge>
        <feMergeNode in="kept-source" />
        <feMergeNode in="burning" />
      </feMerge>
    </filter>
  </svg>
</template>

<style scoped>
.dissolve-filter {
  position: absolute;
  width: 0;
  height: 0;
  pointer-events: none;
}
</style>
