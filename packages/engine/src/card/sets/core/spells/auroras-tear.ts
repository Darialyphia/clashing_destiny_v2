import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

export const aurorasTear: SpellBlueprint<MinionCard> = {
  id: 'aurorasTear',
  name: "Aurora's Tear",
  description: dedent /*html*/ `
  Put an ally minion into its owner's <rt-keyword>Reserve</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/auroras-tear'),
  sounds: {
    play: 'sfx_neutral_spelljammer_attack_swing'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_f3_aurorastears', animation: 'default', offset: { x: 0, y: -10 } }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleAllyMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleAllyMinionTargetRules.getTargets({
      game,
      card,
      label: 'Select an ally minion to put into your Reserve',
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: {
        shouldPick: () => 1
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.addToReserve();
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
