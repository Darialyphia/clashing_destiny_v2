/** how many components ask for each class: a page can leave after the next one came */
const counts = new Map<string, number>();
const change = (name: string, by: 1 | -1) => {
  const count = (counts.get(name) ?? 0) + by;
  counts.set(name, count);
  document.body.classList.toggle(name, count > 0);
};

/**
 * Puts a class on the body while the component is there, for the style of what is outside of it.
 * Use it instead of `body:has(…)`: with one of those, the browser goes through the styles of the whole page again
 * for every card that is added to it.
 */
export const useBodyClass = (
  name: string,
  isOn: MaybeRefOrGetter<boolean> = true
) => {
  watch(
    () => toValue(isOn),
    (isOn, _, onCleanup) => {
      if (!isOn) return;
      change(name, 1);
      onCleanup(() => change(name, -1));
    },
    { immediate: true }
  );
};
