// the valid target (board space or card) under the card being dragged from the hand, if any:
// it is where the card would be played if it was dropped now
const hoveredDropTargetId = ref<string | null>(null);

export const useDropTargetHover = () => {
  const enter = (id: string) => {
    hoveredDropTargetId.value = id;
  };

  const leave = (id: string) => {
    if (hoveredDropTargetId.value === id) hoveredDropTargetId.value = null;
  };

  return {
    hoveredDropTargetId: readonly(hoveredDropTargetId),
    enter,
    leave
  };
};
