/** What the player can do once a game is over. */
export type EndAction = {
  label: string;
  run: () => void;
  /** for another game with the same deck: a beaten champion gets back up */
  isRematch?: boolean;
  isBusy?: boolean;
};
