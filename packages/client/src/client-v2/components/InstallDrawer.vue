<script setup lang="ts">
import { useInstall } from '@/shared/composables/useInstall';
import Drawer from './Drawer.vue';

/** How to install the game where the browser can't do it by itself. */
const { method } = useInstall();
</script>

<template>
  <Drawer name="install" label="Install the game">
    <div class="content scroll">
      <h2>Install the game</h2>
      <template v-if="method === 'other-browser'">
        <p>The game can’t be installed from inside another app.</p>
        <p>
          Open this page in your browser, Safari or Chrome for instance, and
          come back to this button.
        </p>
      </template>
      <template v-else>
        <ol>
          <li>
            <span class="icon i-mdi-export-variant" />
            <p>
              Tap
              <strong>Share</strong>
              in your browser
              <small>
                Can’t see it? Look behind the
                <span
                  class="i-mdi-dots-horizontal"
                  role="img"
                  aria-label="More"
                />
                button
              </small>
            </p>
          </li>
          <li>
            <span class="icon i-mdi-plus-box-outline" />
            <p>
              Choose
              <strong>Add to Home Screen</strong>
              <small>You may have to scroll down to find it</small>
            </p>
          </li>
          <li>
            <span class="icon i-mdi-cellphone" />
            <p>
              Open the game from your home screen
              <small>
                You will have to log in again: your account and your cards are
                still there
              </small>
            </p>
          </li>
        </ol>
      </template>
    </div>
  </Drawer>
</template>

<style scoped lang="postcss">
.content {
  min-height: 0;
  margin: 0.4rem;
  padding: 1.2rem 1.4rem 1.4rem;
}
p {
  font-size: 1.4rem;
}
h2 {
  margin-bottom: 0.8rem;
  font-size: 2.2rem;
}
.content > p + p {
  margin-top: 0.8rem;
}
ol {
  display: grid;
  gap: 1.2rem;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  gap: 1.1rem;
}
.icon {
  flex: none;
  font-size: 2.6rem;
  color: var(--cyan);
}
small {
  display: block;
  font-size: 1.2rem;
  color: var(--soft);
  > span {
    display: inline-block;
    vertical-align: middle;
    font-size: 1.5em;
  }
}
</style>
