import dedent from 'dedent';
import { evaluateStun, predictCombat } from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { OnAttackModifier } from '../../../../modifier/modifiers/on-attack.modifier';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const wolfRaven: MinionBlueprint = {
  id: 'wolf-raven',
  name: 'Wolf Raven',
  description: dedent /*html*/ `
  <rt-trigger>On Attack</rt-trigger> <rt-keyword>Stun</rt-keyword> my attack target.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/wolf-raven'),
  sounds: {
    play: 'sfx_spell_amplification',
    attack: 'sfx_neutral_dragonlark_attack_swing',
    dealDamage: 'sfx_neutral_dragonlark_attack_impact',
    takeDamage: 'sfx_neutral_dragonlark_hit',
    death: 'sfx_neutral_dragonlark_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 2,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnAttackModifier(game, card, {
        async handler(event) {
          await event.data.target.modifiers.add(new StunnedModifier(game, card));
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    // the stun only matters if the target survives the attack
    shouldAttack: (game, card, target, base) =>
      predictCombat(card, target).targetDies
        ? base
        : base + evaluateStun(game, card.player, target)
  })
};
