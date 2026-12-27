import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { predict } from '../../../card-actions-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { ChannelModifier } from '../../../../modifier/modifiers/channel.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { channelTrait } from '../../../../ai/minion-traits';
import { evaluateCardsGained } from '../../../../ai/evaluation';

export const fateWatcher: MinionBlueprint = {
  id: 'fate-watcher',
  name: 'Fate Watcher',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location><rt-keyword>Channel</rt-keyword>: <rt-keyword>Predict</rt-keyword>, then draw a card into your <rt-keyword>Reserve</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/fate-watcher'),
  sounds: {
    play: 'sfx_unit_deploy',
    attack: 'sfx_neutral_bloodtearalchemist_attack_swing',
    dealDamage: 'sfx_neutral_bloodtearalchemist_attack_impact',
    takeDamage: 'sfx_neutral_bloodtearalchemist_hit',
    death: 'sfx_neutral_bloodtearalchemist_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new ChannelModifier('fate-watcher-channel', game, card, {
        async handler() {
          await predict(game, card);
          await card.player.cardManager.drawIntoReserve(1);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    channelTrait((game, card) => evaluateCardsGained(card.player, card.player))
  )
};
