import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { ChannelModifier } from '../../../../modifier/modifiers/channel.modifier';
import { SimpleSupplyModifier } from '../../../../modifier/modifiers/simple-supply-modifier';
import type { MinionCard } from '../../../entities/minion.entity';

export const manaForger: MinionBlueprint = {
  id: 'mana-forger',
  name: 'Mana Forger',
  description: dedent /*html*/ `
  <rt-keyword>Channel</rt-keyword>: Give a random card in your hand +1 Supply.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/mana-forger'),
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    // Supply modifiers don't scale with stacks, so each channel needs its own modifier type
    let channelCount = 0;

    await card.modifiers.add(
      new ChannelModifier<MinionCard>('mana-forger-channel', game, card, {
        async handler() {
          const hand = card.player.cardManager.hand;
          if (hand.length === 0) return;

          const target = hand[game.rngSystem.nextInt(hand.length - 1)];
          await target.modifiers.add(
            new SimpleSupplyModifier(
              `mana-forger-supply-${card.id}-${channelCount++}`,
              game,
              card,
              { amount: 1 }
            )
          );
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
