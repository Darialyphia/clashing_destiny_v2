import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { ChannelModifier } from '../../../../modifier/modifiers/channel.modifier';
import { SimpleManacostModifier } from '../../../../modifier/modifiers/simple-manacost-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { channelTrait } from '../../../../ai/minion-traits';
import { evaluateManaGained } from '../../../../ai/evaluation';

const CONFIG = {
  TAX: 1
};

// the opponent will not play every card in their hand soon: only count a few of them
const TAXED_CARDS_ESTIMATE = 2;

export const soulArbiter: MinionBlueprint = {
  id: 'soul-arbiter',
  name: 'Soul Arbiter',
  description: dedent /*html*/ `
  <rt-keyword>Channel</rt-keyword>: Increase the cost of cards in your opponent's hand by <rt-mana>${CONFIG.TAX}</rt-mana>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/soul-arbiter'),
  sounds: {
    play: 'sfx_spell_blindscorch',
    attack: 'sfx_neutral_sunelemental_attack_swing',
    dealDamage: 'sfx_neutral_sunelemental_impact',
    takeDamage: 'sfx_neutral_sunelemental_hit',
    death: 'sfx_neutral_sunelemental_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new ChannelModifier('soul-arbiter-channel', game, card, {
        async handler() {
          // one modifier type per Arbiter and turn, so each Channel stacks instead of refreshing
          const modifierType = `soul-arbiter-mana-cost-debuff-${card.id}-${game.turnSystem.elapsedTurns}`;

          for (const cardInHand of [...card.player.opponent.cardManager.hand]) {
            await cardInHand.modifiers.add(
              new SimpleManacostModifier(modifierType, game, card, { amount: CONFIG.TAX })
            );
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    channelTrait((game, card) =>
      evaluateManaGained(
        card.player.opponent,
        card.player,
        -CONFIG.TAX *
          Math.min(card.player.opponent.cardManager.hand.length, TAXED_CARDS_ESTIMATE)
      )
    )
  )
};
