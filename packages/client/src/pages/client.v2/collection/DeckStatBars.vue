<script setup lang="ts">
export type StatBar = {
  id: string | number;
  label: string | number;
  value: number;
  /** next to the end of the bar */
  text: string | number;
  /** after the text, when there is room for it */
  detail?: string;
  /** read out loud, and shown when it is hovered */
  title: string;
  /** how much of the value is picked */
  picked?: number;
};

/** Bars that can stand for some cards of the deck: picking one picks them, and every chart shows its share of them. */
const {
  bars,
  max,
  isPickable = false,
  isHorizontal = false
} = defineProps<{
  label: string;
  bars: StatBar[];
  /** the value of a full bar, the highest one if there is none */
  max?: number;
  isPickable?: boolean;
  isHorizontal?: boolean;
}>();
const emit = defineEmits<{ pick: [id: StatBar['id']] }>();

const full = computed(
  () => max ?? Math.max(1, ...bars.map(({ value }) => value))
);
const isPicked = ({ value, picked }: StatBar) => value > 0 && picked === value;
</script>

<template>
  <ol
    class="stat-bars"
    :class="{ 'is-horizontal': isHorizontal }"
    :aria-label="label"
  >
    <li v-for="bar in bars" :key="bar.id">
      <component
        :is="isPickable ? 'button' : 'span'"
        class="bar"
        :class="{ 'is-empty': !bar.value }"
        :title="bar.title"
        :aria-label="isPickable ? bar.title : undefined"
        :aria-pressed="isPickable ? isPicked(bar) : undefined"
        :disabled="isPickable ? !bar.value : undefined"
        :style="{
          '--size': bar.value / full,
          '--picked': bar.value ? (bar.picked ?? 0) / bar.value : 0
        }"
        @click="isPickable && emit('pick', bar.id)"
      >
        <span class="label">{{ bar.label }}</span>
        <span class="plot">
          <i class="fill"><i /></i>
          <span class="value">
            {{ bar.text }}
            <small v-if="bar.detail">{{ bar.detail }}</small>
          </span>
        </span>
      </component>
    </li>
  </ol>
</template>

<style scoped lang="postcss">
.stat-bars {
  /* the room for the value over a full bar, or after it */
  --room: 2.2rem;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  min-height: 0;
  padding: 0;
  list-style: none;
  &.is-horizontal {
    --room: 6.5rem;
    grid-auto-flow: row;
    grid-auto-rows: minmax(0, 1fr);
  }
}
li {
  display: grid;
  min-height: 0;
  padding: 0;
}
.bar {
  display: flex;
  flex-direction: column-reverse;
  min-width: 0;
  min-height: 0;
  padding: 0;
  text-align: center;
  .is-horizontal & {
    flex-direction: row;
    align-items: center;
    text-align: left;
  }
}
button.bar:not(:disabled):hover {
  background: #ffffff14;
}
.bar:focus-visible {
  outline-offset: -0.2rem;
}
.label {
  flex: none;
  padding-top: 0.4rem;
  font-size: 1.2rem;
  font-weight: 700;
  color: var(--soft);
  .is-horizontal & {
    width: 6.5rem;
    padding: 0 0 0 0.6rem;
  }
}
/* the lines of the plots touch: together, they are the axis */
.plot {
  position: relative;
  flex: 1;
  min-height: 0;
  border-bottom: 0.12rem solid var(--line);
  .is-horizontal & {
    height: 100%;
    border-bottom: 0;
    border-left: 0.12rem solid var(--line);
  }
}
.fill {
  position: absolute;
  left: 50%;
  bottom: 0;
  width: min(3rem, 72%);
  height: calc((100% - var(--room)) * var(--size));
  translate: -50%;
  background: linear-gradient(
    var(--accent),
    color-mix(in srgb, var(--accent) 55%, var(--surface))
  );
  transition:
    height 0.5s var(--spring),
    width 0.5s var(--spring);
  /* the share of it that is picked */
  i {
    position: absolute;
    left: 0;
    bottom: 0;
    width: 100%;
    height: calc(100% * var(--picked));
    background: var(--cyan);
    transition:
      height 0.3s,
      width 0.3s;
  }
  .is-horizontal & {
    left: 0;
    bottom: auto;
    top: 50%;
    width: calc((100% - var(--room)) * var(--size));
    height: min(1.5rem, 72%);
    translate: 0 -50%;
    background: linear-gradient(
      90deg,
      color-mix(in srgb, var(--accent) 55%, var(--surface)),
      var(--accent)
    );
    i {
      width: calc(100% * var(--picked));
      height: 100%;
    }
  }
}
.value {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc((100% - var(--room)) * var(--size) + 0.2rem);
  font-size: 1.35rem;
  font-weight: 900;
  line-height: 1.3;
  white-space: nowrap;
  small {
    margin-left: 0.3rem;
    font-size: 1.1rem;
    font-weight: 400;
    color: var(--soft);
  }
  .is-horizontal & {
    left: calc((100% - var(--room)) * var(--size) + 0.7rem);
    right: auto;
    bottom: auto;
    top: 50%;
    translate: 0 -50%;
  }
}
.is-empty :is(.label, .value) {
  font-weight: 400;
  color: var(--mute);
}
</style>
