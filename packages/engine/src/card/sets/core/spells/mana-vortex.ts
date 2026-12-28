import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt, isSpell } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { SimpleManacostModifier } from '../../../../modifier/modifiers/simple-manacost-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  COST_REDUCTION: 1,
  MINIMUM_COST: 1
};

export const manaVortex: SpellBlueprint = {
  id: 'manaVortex',
  name: 'Mana Vortex',
  description: dedent /*html*/ `
  Draw a card. Reduce the cost of spells in your hand by ${CONFIG.COST_REDUCTION}, to a minimum of ${CONFIG.MINIMUM_COST}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/mana-vortex'),
  sounds: {
    play: 'sfx_spell_manavortex'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_impactred',
          animation: 'impactredbig',
          offset: { x: 0, y: 35 },
          rotation: -90
        },
        { sprite: 'fx_f2_manavortex', animation: 'default', offset: { x: 0, y: 45 } },
        {
          sprite: 'fx_smoke',
          animation: 'explosiondarkplume',
          offset: { x: 2.5, y: -25 },
          rotation: 15
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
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
  async onInit() {},
  async onPlay(game, card) {
    await card.player.cardManager.draw(1);
    const spellsInHand = card.player.cardManager.hand.filter(isSpell);
    for (const spell of spellsInHand) {
      await spell.modifiers.add(
        new SimpleManacostModifier('mana-vortex-discount', game, card, {
          amount: -CONFIG.COST_REDUCTION,
          minimumCost: CONFIG.MINIMUM_COST
        })
      );
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
