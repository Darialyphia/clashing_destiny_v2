import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  singleEnemyMinionTargetRules,
  singleEnemyTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

export const tutorialFocusedStrike: SpellBlueprint<MinionCard> = {
  id: 'tutorial-focused-strike',
  name: 'Focused Strike',
  description: dedent /*html*/ `
  Deal 2 damage to an enemy minion.
  `,
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('spells/true-strike'),
  sounds: {
    play: 'sfx_spell_truestrike'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_f1_truestrike', animation: 'default', offset: { x: 0, y: 30 } },
        { sprite: 'fx_energyhaloground', animation: 'default', offset: { x: 0, y: -30 } }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.TOKEN,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  canPlay: (game, card) => singleEnemyMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleEnemyTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: {
        shouldPick: () => 1
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.takeDamage(card, new SpellDamage(2, card));
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
