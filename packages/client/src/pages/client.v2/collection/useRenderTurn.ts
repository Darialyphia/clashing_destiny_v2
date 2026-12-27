const waiting: Ref<boolean>[] = [];
let frame = 0;

const giveTurn = () => {
  const next = waiting.shift();
  if (next) next.value = true;
  frame = waiting.length ? requestAnimationFrame(giveTurn) : 0;
};

/**
 * Turns true when the component may render what is slow in it. Only one does per frame, in the order they were
 * created: many at once would freeze the animations of the page.
 */
export const useRenderTurn = () => {
  const isMyTurn = ref(false);
  waiting.push(isMyTurn);
  frame ||= requestAnimationFrame(giveTurn);

  onScopeDispose(() => {
    const index = waiting.indexOf(isMyTurn);
    if (index !== -1) waiting.splice(index, 1);
  });

  return isMyTurn;
};
