import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { LoyaltyModifier } from '../../../../modifier/modifiers/loyalty.modifier';

export const tempest: SpellBlueprint = {
  id: 'tempest',
  name: 'Tempest',
  description: dedent /*html*/ `
  <rt-keyword>Loyalty 1</rt-keyword>.
  Deal 2 damage to all minions.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/tempest'),
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({ game, card, canCancel: true }),
  async onInit(game, card) {
    await card.modifiers.add(new LoyaltyModifier(game, card, { amount: 1 }));
  },
  async onPlay(game, card) {
    const targets = [...card.player.minions, ...card.player.opponent.minions];

    for (const target of targets) {
      await target.takeDamage(card, new SpellDamage(2, card));
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
