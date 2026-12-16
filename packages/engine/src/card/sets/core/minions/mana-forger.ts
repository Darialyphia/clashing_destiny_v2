import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isSpell } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { ChannelModifier } from '../../../../modifier/modifiers/channel.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import { SimpleManacostModifier } from '../../../../modifier/modifiers/simple-manacost-modifier';
import { channelTrait } from '../../../../ai/minion-traits';
import { evaluateManaGained } from '../../../../ai/evaluation';

const CONFIG = {
  COST_REDUCTION: 1
};

export const manaForger: MinionBlueprint = {
  id: 'mana-forger',
  name: 'Mana Forger',
  description: dedent /*html*/ `
  <rt-keyword>Channel</rt-keyword>: Reduce the mana costs of spells in your hand by ${CONFIG.COST_REDUCTION}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/mana-forger'),
  sounds: {
    play: 'sfx_unit_deploy_3',
    attack: 'sfx_neutral_artifacthunter_attack_swing',
    dealDamage: 'sfx_neutral_artifacthunter_attack_impact',
    takeDamage: 'sfx_neutral_artifacthunter_hit',
    death: 'sfx_neutral_artifacthunter_death'
  },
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

    await card.modifiers.add(
      new ChannelModifier<MinionCard>('mana-forger-channel', game, card, {
        async handler() {
          const affectedCards = card.player.cardManager.hand.filter(isSpell);
          for (const c of affectedCards) {
            await c.modifiers.add(
              new SimpleManacostModifier(`mana-forger-supply-${card.id}`, game, card, {
                amount: -CONFIG.COST_REDUCTION
              })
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
        card.player,
        card.player,
        CONFIG.COST_REDUCTION * card.player.cardManager.hand.filter(isSpell).length
      )
    )
  )
};
