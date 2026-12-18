import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  minionTargetRules,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { InstantModifier } from '../../../../modifier/modifiers/instant.modifier';
import { FACTION_IDS } from '../../../factions/factions';

export const juxtaposition: SpellBlueprint<MinionCard> = {
  id: 'juxtaposition',
  name: 'Juxtaposition',
  description: dedent /*html*/ `
  <rt-keyword>Instant</rt-keyword>. Swap the position of two minions with the same owner.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/juxtaposition'),
  sounds: {
    play: 'sfx_neutral_crossbones_attack_swing'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 2,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (game, card) =>
    minionTargetRules.canPlay(game, card, {
      min: 2,
      predicate: minion =>
        minion.player.minions.filter(
          minion => minion.canBeTargeted(card) && minion.canMove
        ).length >= 2
    }),
  getTargets: (game, card) => {
    return minionTargetRules.getTargets({
      game,
      card,
      min: 2,
      max: 2,
      label: 'Select two minions to swap',
      allowRepeat: false,
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      predicate: (minion, selected) => {
        if (selected.length === 0) return minion.canMove;
        return minion.canSwapPositionWith(selected[0] as MinionCard);
      },
      aiHints: {
        shouldPick: () => 1
      }
    });
  },
  async onInit(game, card) {
    await card.modifiers.add(new InstantModifier(game, card));
  },
  async onPlay(game, card, targets) {
    const [minion1, minion2] = targets.cards;
    if (!minion1 || !minion2) return;

    await minion1.player.boardSide.swapMinionPositions(minion1, minion2);
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
