import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { CleaveModifier } from '../../../../modifier/modifiers/cleave.modifier';
import { OnAttackModifier } from '../../../../modifier/modifiers/on-attack.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { evaluateAoeDamage } from '../../../../ai/evaluation';

const CONFIG = {
  CLEAVE: 1,
  DAMAGE: 1
};

export const thunderhorn: MinionBlueprint = {
  id: 'thunderhorn',
  name: 'Thunderhorn',
  description: dedent /*html*/ `
  <rt-keyword>Cleave ${CONFIG.CLEAVE}</rt-keyword>. 
  <rt-trigger>On Attack</rt-trigger> I deal ${CONFIG.DAMAGE} damage to enemy minions in base.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/thunderhorn'),
  sounds: {
    play: 'sfx_unit_deploy',
    attack: 'sfx_f6_seismicelemental_attack_impact',
    dealDamage: 'sfx_f2_lanternfox_death',
    takeDamage: 'sfx_neutral_golembloodshard_hit',
    death: 'sfx_f2_lanternfox_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 5,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new CleaveModifier(game, card, { amount: CONFIG.CLEAVE }));
    await card.modifiers.add(
      new OnAttackModifier(game, card, {
        async handler() {
          // copy the list: minions dying mid-loop leave the base
          const targets = [...card.player.opponent.minionsInBase];
          for (const target of targets) {
            await target.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    shouldAttack: (game, card, _target, base) =>
      base +
      evaluateAoeDamage(
        game,
        card.player,
        () => new AbilityDamage(CONFIG.DAMAGE),
        card.player.opponent.minionsInBase
      )
  })
};
