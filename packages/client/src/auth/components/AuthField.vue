<script setup lang="ts">
/** A labelled field of an AuthForm. Everything it doesn't know about goes to the input. */
defineOptions({ inheritAttrs: false });
const { id, label, error } = defineProps<{
  id: string;
  label: string;
  error?: string;
}>();
const modelValue = defineModel<string>();
</script>

<template>
  <div class="auth-field">
    <div class="label">
      <label :for="id">{{ label }}</label>
      <slot name="aside" />
    </div>
    <input
      :id="id"
      v-bind="$attrs"
      v-model="modelValue"
      class="field"
      :aria-invalid="!!error"
      :aria-describedby="error ? `${id}-error` : undefined"
    />
    <p v-if="error" :id="`${id}-error`" class="error" role="alert">
      {{ error }}
    </p>
  </div>
</template>

<style scoped lang="postcss">
.auth-field {
  display: grid;
  gap: 0.35em;
}
.label {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
}
label {
  font-weight: 700;
  color: var(--gold);
}
.error {
  margin: 0;
  font-size: 0.9em;
  color: #ff9aa3;
}
</style>
