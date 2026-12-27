import './styles/global.css';
// @ts-ignore
import 'open-props/postcss/style';
// @ts-ignore
import 'open-props/colors-hsl';

import '@/assets';

import { createApp } from 'vue';
import { routes, handleHotUpdate } from 'vue-router/auto-routes';
import { createRouter, createWebHistory } from 'vue-router';
import { createPinia } from 'pinia';
import { autoAnimatePlugin } from '@formkit/auto-animate/vue';
import App from './App.vue';
// import { useAssetsProvider } from './shared/composables/useAssets';
import gsap from 'gsap';
import { MotionPathPlugin, Flip } from 'gsap/all';

import Vue3TouchEvents, {
  type Vue3TouchEventsOptions
} from 'vue3-touch-events';
import Trigger from './shared/components/RichText/Trigger.vue';
import Keyword from './shared/components/RichText/Keyword.vue';
import Mana from './shared/components/RichText/Mana.vue';
import Ability from './shared/components/RichText/Ability.vue';
import Card from './shared/components/RichText/Card.vue';
import Location from './shared/components/RichText/Location.vue';
import Dynamic from './shared/components/RichText/Dynamic.vue';
import Exhaust from './shared/components/RichText/Exhaust.vue';
import Timing from './shared/components/RichText/Timing.vue';
import LevelBonus from './shared/components/RichText/LevelBonus.vue';
import { createConvexVue } from './convex/plugin';
import { redirectToChosenUi } from './shared/composables/useHomeRoute';

gsap.install(window);
gsap.registerPlugin(MotionPathPlugin);
gsap.registerPlugin(Flip);

if (
  (window.navigator as any).standalone ||
  window.matchMedia('(display-mode: standalone)').matches
) {
  if (screen.orientation && (screen.orientation as any).lock) {
    (screen.orientation as any)
      .lock('landscape')
      .then(() => console.log('Orientation locked to landscape'))
      .catch((err: unknown) => console.error('Orientation lock failed: ', err));
  }
}

const app = createApp(App);

const router = createRouter({
  history: createWebHistory(),
  routes
});
router.beforeEach(redirectToChosenUi);

const pinia = createPinia();
const convexVue = createConvexVue({
  convexUrl: import.meta.env.VITE_CONVEX_URL
});

app.use(router);
app.use(convexVue);
app.use(pinia);
app.use(autoAnimatePlugin);
app.use<Vue3TouchEventsOptions>(Vue3TouchEvents, {});
app.component('rt-trigger', Trigger);
app.component('rt-keyword', Keyword);
app.component('rt-mana', Mana);
app.component('rt-ability', Ability);
app.component('rt-card', Card);
app.component('rt-location', Location);
app.component('rt-dynamic', Dynamic);
app.component('rt-exhaust', Exhaust);
app.component('rt-timing', Timing);
app.component('rt-level-bonus', LevelBonus);
app.mount('#app');

if (import.meta.hot) {
  handleHotUpdate(router);
}
