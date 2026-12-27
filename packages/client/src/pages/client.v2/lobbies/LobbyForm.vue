<script setup lang="ts">
import { useMe } from '@/auth/composables/useMe';
import { useLobbies } from './useLobbies';

const { create, isOpening, isJoining, canEnter } = useLobbies();
const { data: me } = useMe();

const draft = reactive({
  name: `${me.value?.username ?? 'My'}’s lobby`,
  password: ''
});
const nameInput = useTemplateRef('nameInput');
onMounted(() => nameInput.value?.select());
</script>

<template>
  <form class="create-form" data-in @submit.prevent="create(draft)">
    <i class="px-frame px-cut" />
    <h2>Create a lobby</h2>
    <label>
      Name
      <input
        ref="nameInput"
        v-model="draft.name"
        class="field"
        maxlength="40"
        required
      />
    </label>
    <label>
      Password
      <input
        v-model="draft.password"
        class="field"
        placeholder="Leave empty to let anyone in"
        autocomplete="off"
      />
    </label>
    <button
      class="btn is-main px-cut"
      :disabled="!draft.name.trim() || !canEnter || isOpening || isJoining"
    >
      Create
    </button>
  </form>
</template>

<style scoped lang="postcss">
.create-form {
  position: absolute;
  left: 53%;
  top: 62%;
  isolation: isolate;
  width: 32rem;
  /* centred between the heading and the bottom */
  margin: -17rem 0 0 -16rem;
  display: grid;
  gap: 1.4rem;
  padding: 2rem;
  font-size: 1.25rem;
}
h2 {
  font-size: 2.4rem;
}
label {
  display: grid;
  gap: 0.4rem;
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--gold);
}
.field {
  font-size: 1.25rem;
  font-weight: 400;
}
.is-compact .create-form {
  width: 27rem;
  margin: -20rem 0 0 -13rem;
  padding: 1.4rem;
  gap: 1rem;
}
</style>
