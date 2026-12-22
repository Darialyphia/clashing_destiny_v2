import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt, isMinion } from '../../../card-utils';
import type { MinionCard } from '../../../entities/minion.entity';
import { OnAttackModifier } from '../../../../modifier/modifiers/on-attack.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { evaluateDamage } from '../../../../ai/evaluation';

const CONFIG = {
  DAMAGE: 2
};

/**
 * every minion on a battlefield, with the minion in front of it, on both battlefields and both sides
 * a pair facing each other hits both ways
 */
const getClashes = (card: MinionCard) =>
  [
    ...card.player.minionsInBattlefield,
    ...card.player.opponent.minionsInBattlefield
  ].flatMap(minion => {
    const target = minion.position?.inFront?.card;
    return target && isMinion(target) ? [{ minion, target }] : [];
  });

export const lavalasher: MinionBlueprint = {
  id: 'lavalasher',
  name: 'Lavalasher',
  description: dedent /*html*/ `
  <rt-trigger>On Attack</rt-trigger> All minions at a battlefield deal ${CONFIG.DAMAGE} damage to the minion in front of them.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/lavalasher'),
  sounds: {
    play: 'sfx_unit_deploy_1',
    attack: 'sfx_neutral_golembloodshard_attack_swing',
    dealDamage: 'sfx_neutral_golembloodshard_attack_impact',
    takeDamage: 'sfx_neutral_golembloodshard_hit',
    death: 'sfx_neutral_golembloodshard_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 4,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnAttackModifier(game, card, {
        async handler() {
          // all at once: the clashes are found before any damage, so a minion killed first still strikes
          for (const { minion, target } of getClashes(card)) {
            if (!target.isOnBoard) continue;
            await target.takeDamage(minion, new AbilityDamage(CONFIG.DAMAGE));
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    // before the strike: good where its minions face weaker ones, bad where they face stronger ones
    shouldAttack: (game, card, _target, base) =>
      base +
      getClashes(card).reduce(
        (total, { target }) =>
          total +
          evaluateDamage(game, card.player, target, new AbilityDamage(CONFIG.DAMAGE)),
        0
      )
  })
};
