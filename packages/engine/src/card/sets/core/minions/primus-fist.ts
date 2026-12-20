import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onEnterAtSpaceTrait } from '../../../../ai/minion-traits';
import { evaluateStatBuff } from '../../../../ai/evaluation';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  ATTACK_BUFF: 1
};

export const primusFist: MinionBlueprint = {
  id: 'primus-fist',
  name: 'Primus Fist',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Give adjacent allies +0/+${CONFIG.ATTACK_BUFF}/+0.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/primus-fist'),
  sounds: {
    play: 'sfx_unit_deploy',
    attack: 'sfx_f5_vindicator_attack_impact',
    dealDamage: 'sfx_neutral_grimrock_attack_impact',
    takeDamage: 'sfx_neutral_grimrock_hit',
    death: 'sfx_neutral_grimrock_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const targets = card.position!.adjacentCards.filter(isMinion);

          for (const target of targets) {
            await target.modifiers.add(
              new SimpleAttackBuffModifier('primus-fist-atk-buff', game, card, {
                amount: CONFIG.ATTACK_BUFF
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
    // the buff on the allies next to the space it is summoned at
    onEnterAtSpaceTrait((game, card, space) =>
      space.adjacentCards
        .filter(isMinion)
        .filter(ally => ally.isAlly(card))
        .reduce(
          (total, ally) =>
            total +
            evaluateStatBuff(game, card.player, ally, { atk: CONFIG.ATTACK_BUFF }),
          0
        )
    )
  )
};
