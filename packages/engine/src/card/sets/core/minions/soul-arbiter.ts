import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { ChannelModifier } from '../../../../modifier/modifiers/channel.modifier';
import { SimpleManacostModifier } from '../../../../modifier/modifiers/simple-manacost-modifier';
import { SimpleSupplyModifier } from '../../../../modifier/modifiers/simple-supply-modifier';
import { FACTION_IDS } from '../../../factions/factions';

export const soulArbiter: MinionBlueprint = {
  id: 'soul-arbiter',
  name: 'Soul Arbiter',
  description: dedent /*html*/ `
  <rt-keyword>Channel</rt-keyword>: Cards in the enemy Supply Zone cost <rt-mana>1</rt-mana> more.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/soul-arbiter'),
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new ChannelModifier('soul-arbiter-channel', game, card, {
        async handler() {
          const cardsInSupply = Array.from(card.player.opponent.cardManager.supply);

          for (const cardInSupply of cardsInSupply) {
            await cardInSupply.modifiers.add(
              new SimpleManacostModifier('soul-arbiter-mana-cost-debuff', game, card, {
                amount: 1
              })
            );
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    getThreatScore: () => 1
  }
};
