import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { ZealModifier } from '../../../../modifier/modifiers/zeal.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { zealTrait } from '../../../../ai/minion-traits';
import { evaluateStatBuff } from '../../../../ai/evaluation';

const CONFIG = {
  ZEAL: 2,
  ATTACK_BUFF: 1
};

export const windbladeAdept: MinionBlueprint = {
  id: 'windblade-adept',
  name: 'Windblade Adept',
  description: dedent /*html*/ `
  <rt-keyword>Zeal ${CONFIG.ZEAL}</rt-keyword>: I have +0/+${CONFIG.ATTACK_BUFF}/+0.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/windblade-adept'),
  sounds: {
    play: 'sfx_spell_immolation_b',
    attack: 'sfx_f2melee_attack_swing_2',
    dealDamage: 'sfx_f2melee_attack_impact_1',
    takeDamage: 'sfx_f2melee_hit_2',
    death: 'sfx_f2melee_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 2,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new ZealModifier('windblade-adept-zeal', game, card, {
        amount: CONFIG.ZEAL,
        zealedModifiers: [
          new SimpleAttackBuffModifier('windblade-adept-atk', game, card, {
            amount: CONFIG.ATTACK_BUFF
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    zealTrait(CONFIG.ZEAL, (game, card) =>
      evaluateStatBuff(game, card.player, card, { atk: CONFIG.ATTACK_BUFF })
    )
  )
};
