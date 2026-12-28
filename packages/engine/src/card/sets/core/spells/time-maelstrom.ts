import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { LoyaltyModifier } from '../../../../modifier/modifiers/loyalty.modifier';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  LOYALTY: 2
};

export const timeMaelstrom: SpellBlueprint = {
  id: 'time-maelstrom',
  name: 'Time Maelstrom',
  description: dedent /*html*/ `
  <rt-keyword>Loyalty ${CONFIG.LOYALTY}</rt-keyword>
  End the turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/time-maelstrom'),
  sounds: {
    play: 'sfx_spell_manavortex'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          type: 'distortion',
          shape: 'vortex',
          radius: 62.5,
          duration: 2000,
          color: '#ff9600',
          offset: { x: 0, y: 40 }
        },
        {
          sprite: 'f3_fx_entropicdecay',
          animation: 'default',
          offset: { x: 0, y: 45 },
          reverse: true
        },
        {
          sprite: 'fx_f5_earthsphere_orange',
          animation: 'default',
          offset: { x: 0, y: 22.5 }
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.LEGENDARY,
  manaCost: 6,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({
      game,
      card,
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    }),
  async onInit(game, card) {
    await card.modifiers.add(
      new LoyaltyModifier(game, card, {
        amount: CONFIG.LOYALTY
      })
    );
  },
  async onPlay(game) {
    await game.inputSystem.schedule(async () => {
      await game.gamePhaseSystem.endTurn();
    });
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
