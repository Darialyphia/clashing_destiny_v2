<script setup lang="ts">
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import CardStrip from '@/client-v2/components/CardStrip.vue';
import PixelSprite from '@/client-v2/components/PixelSprite.vue';
import { useStage } from '@/client-v2/composables/useStage';
import { minionSprite } from '@/client-v2/minion-sprite';
import { useCardQuiz } from '@/matchmaking/composables/useCardQuiz';

/** Something to do in the matchmaking queue. */
const emit = defineEmits<{ close: [] }>();
const { scale } = useStage();
const {
  question,
  streak,
  bestStreak,
  isAnswered,
  isCorrect,
  isArtQuestion,
  isSilhouetteQuestion,
  masked,
  next,
  answer,
  getChoiceState
} = useCardQuiz();
</script>

<template>
  <section class="card-quiz" data-in="left" aria-labelledby="card-quiz-title">
    <i class="px-frame px-cut" />
    <header>
      <h2 id="card-quiz-title">While you wait</h2>
      <p>
        Streak
        <b>{{ streak }}</b>
      </p>
      <p>
        Best
        <b>{{ bestStreak }}</b>
      </p>
      <button aria-label="Close the quiz" title="Close" @click="emit('close')">
        <span class="i-mdi-close" />
      </button>
    </header>

    <div class="body">
      <Transition name="card" mode="out-in">
        <div
          :key="question.id"
          class="card"
          :style="{ '--pixel-scale': 2.1 * scale }"
          @click="isAnswered && next()"
        >
          <div v-if="isSilhouetteQuestion" class="stage">
            <i class="rays" />
            <span class="figure" :class="{ 'is-revealed': isAnswered }">
              <PixelSprite
                :id="minionSprite(question.blueprint)!"
                :size="3.6"
              />
            </span>
            <strong>{{ isAnswered ? question.blueprint.name : '???' }}</strong>
          </div>
          <BlueprintCard
            v-else
            :blueprint="question.blueprint"
            :masked="masked"
            :is-art-hidden="isArtQuestion && !isAnswered"
            :is-tilt-enabled="false"
          />
          <span v-if="isArtQuestion && !isAnswered" class="hidden-art">?</span>
        </div>
      </Transition>

      <Transition name="question" mode="out-in">
        <div :key="question.id" class="question">
          <p class="prompt">{{ question.prompt }}</p>
          <ul :class="{ 'is-art': isArtQuestion }">
            <li v-for="choice in question.choices" :key="choice.id">
              <button
                class="choice px-cut"
                :class="getChoiceState(choice)"
                :disabled="isAnswered"
                :aria-label="choice.blueprint ? choice.label : undefined"
                @click="answer(choice)"
              >
                <CardStrip
                  v-if="choice.blueprint"
                  :card="choice.blueprint"
                  :size="1.7"
                  class="art"
                />
                <template v-else>{{ choice.label }}</template>
              </button>
            </li>
          </ul>
          <p class="feedback" aria-live="polite">
            <span v-if="isAnswered" :class="{ 'is-correct': isCorrect }">
              {{ isCorrect ? 'Correct!' : 'Not quite…' }}
            </span>
          </p>
        </div>
      </Transition>
    </div>
  </section>
</template>

<style scoped lang="postcss">
.card-quiz {
  --frame-line: linear-gradient(#f0d29a99, #a9794b99);
  position: absolute;
  left: 3rem;
  top: 10rem;
  width: 42rem;
  isolation: isolate;
  filter: drop-shadow(0 1rem 1.2rem rgb(from var(--ink) r g b / 0.5));
}
header {
  display: flex;
  align-items: baseline;
  gap: 1.4rem;
  padding: 1.3rem 1.6rem 1rem;
  font-size: 1.15rem;
  color: var(--soft);
  h2 {
    margin-right: auto;
    font-size: 2.2rem;
    color: var(--bone);
  }
  b {
    color: var(--gold);
    font-variant-numeric: tabular-nums;
  }
  button {
    display: grid;
    align-self: center;
    font-size: 1.7rem;
    color: var(--soft);
    transition: scale 0.4s var(--spring);
    &:hover {
      color: white;
      scale: 1.15;
    }
  }
}
.body {
  display: flex;
  gap: 1.8rem;
  padding: 0 1.6rem 1.6rem;
}

/* as large as a card, so that nothing jumps between two questions */
.card {
  position: relative;
  flex: none;
  width: calc(127 * 2.1 / 16 * 1rem);
  height: calc(184 * 2.1 / 16 * 1rem);
}
.hidden-art {
  position: absolute;
  inset: 12% 0 auto;
  font: 800 7rem/1 var(--display);
  color: var(--gold);
  text-align: center;
  animation: wonder 1.4s ease-in-out infinite alternate;
}
@keyframes wonder {
  to {
    opacity: 0.55;
    scale: 0.92;
  }
}
.stage {
  position: relative;
  height: 100%;
  overflow: hidden;
  background: radial-gradient(
    circle at 50% 45%,
    #fff3c4,
    #f2c14e 24%,
    #c0602a 52%,
    #2a1430 84%
  );
  strong {
    position: absolute;
    inset: auto 0.5rem 1.4rem;
    font: 700 2.1rem/1 var(--display);
    text-align: center;
    text-shadow: 0 0.15rem 0.6rem var(--ink);
  }
}
.rays {
  position: absolute;
  inset: -40%;
  background: repeating-conic-gradient(
    from 0deg at 50% 47%,
    #fff3d650 0 10deg,
    #fff3d600 10deg 20deg
  );
  mask: radial-gradient(circle, #000 15%, #0000 58%);
  animation: turn 40s linear infinite;
}
@keyframes turn {
  to {
    rotate: 1turn;
  }
}
.figure {
  position: absolute;
  left: 50%;
  top: 72%;
  filter: brightness(0);
  &.is-revealed {
    filter: none;
    transition: filter 0.4s;
  }
}

.question {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.prompt {
  min-height: 3.9rem;
  font-size: 1.4rem;
  font-weight: 700;
}
ul {
  display: grid;
  gap: 0.7rem;
  margin-top: 0.8rem;
  padding: 0;
  list-style: none;
  &.is-art {
    grid-template-columns: repeat(3, 1fr);
  }
}
.choice {
  --step: 0.18rem;
  width: 100%;
  min-height: 3.6rem;
  padding: 0.5rem 0.8rem;
  font-size: 1.25rem;
  font-weight: 700;
  text-align: center;
  background: var(--raised);
  transition:
    scale 0.4s var(--spring),
    opacity 0.2s;
  .is-art & {
    padding: 0.4rem;
  }
  &:not(:disabled):hover {
    scale: 1.04;
    filter: brightness(1.2);
  }
  &:focus-visible {
    outline-offset: -0.35rem;
  }
  &.correct {
    color: var(--ink);
    background: linear-gradient(#b4ffce, #57e08a 50%, #35bd6b 52%, #57e08a);
    scale: 1.04;
  }
  &.wrong {
    color: white;
    background: linear-gradient(#e0566a, #b92f4c 50%, #a02540 52%, #b92f4c);
    animation: shake 0.35s;
  }
  &.dimmed {
    opacity: 0.4;
  }
}
@keyframes shake {
  25% {
    translate: -0.35rem 0;
  }
  75% {
    translate: 0.35rem 0;
  }
}
.art {
  height: 6.4rem;
}
.feedback {
  min-height: 2rem;
  margin-top: auto;
  font: 700 1.9rem/1 var(--display);
  color: #ff9a8c;
  .is-correct {
    color: #7debb0;
  }
}

.card-enter-active,
.card-leave-active,
.question-enter-active,
.question-leave-active {
  transition:
    opacity 0.16s,
    transform 0.35s var(--spring);
}
.card-enter-from,
.question-enter-from {
  opacity: 0;
  transform: translateX(1.6rem);
}
.card-leave-to,
.question-leave-to {
  opacity: 0;
  transform: translateX(-1.6rem);
  transition-duration: 0.12s;
}

.is-compact .card-quiz {
  top: 8rem;
  width: 41rem;
}
</style>
