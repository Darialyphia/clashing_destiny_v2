// The card hovered in the battle log, highlighted on the board.
// Kept apart from the UI controller's hoveredCard, which also drives attack arrows
const highlightedCardId = ref<string | null>(null);

export const useBattleLogHighlight = () => highlightedCardId;
