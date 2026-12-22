import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { UntilEndOfCombatModifierMixin } from '../../../../modifier/mixins/until-end-of-combat.mixin';
import { OnAttackModifier } from '../../../../modifier/modifiers/on-attack.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateMinionThreatForAttack } from '../../../../ai/evaluation';

const CONFIG = {
  DEBUFF: { cmd: 0, atk: -2, hp: 0 }
};

export const kitsuneDuelist: MinionBlueprint = {
  id: 'kitsune-duelist',
  name: 'Kitsune Duelist',
  description: dedent /*html*/ `
  <rt-trigger>On Attack</rt-trigger> my attack target gets ${formatStatsBuff(CONFIG.DEBUFF)} until the end of combat.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/kitsune-duelist'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_f2_lanternfox_attack_swing',
    dealDamage: 'sfx_f2_lanternfox_attack_impact',
    takeDamage: 'sfx_f2_lanternfox_hit',
    death: 'sfx_f2_lanternfox_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnAttackModifier(game, card, {
        async handler(event) {
          await event.data.target.modifiers.add(
            new SimpleStatsBuffModifier('kitsune-duelist-debuff', game, card, {
              ...CONFIG.DEBUFF,
              name: 'Kitsune Duelist',
              mixins: [new UntilEndOfCombatModifierMixin(game)]
            })
          );
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    // the target is weakened when it retaliates, and only then
    shouldAttack: (game, card, target) =>
      evaluateMinionThreatForAttack(game, card, target, {
        targetAtkBonus: CONFIG.DEBUFF.atk
      })
  })
};
