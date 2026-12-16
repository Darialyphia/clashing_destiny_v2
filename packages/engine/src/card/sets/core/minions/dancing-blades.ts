import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { onEngageTrait, getEnemyInFront } from '../../../../ai/minion-traits';
import { evaluateDamage } from '../../../../ai/evaluation';

const CONFIG = {
  DAMAGE: 3
};

export const dancingBlades: MinionBlueprint = {
  id: 'dancing-blades',
  name: 'Dancing Blades',
  description: dedent /*html*/ `
  <rt-trigger>On Engage</rt-trigger> I deal ${CONFIG.DAMAGE} damage to the minion in front of me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/dancing-blades'),
  sounds: {
    play: 'sfx_unit_deploy',
    attack: 'sfx_neutral_dancingblades_attack_swing',
    dealDamage: 'sfx_neutral_dancingblades_attack_impact',
    takeDamage: 'sfx_neutral_dancingblades_hit',
    death: 'sfx_neutral_dancingblades_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 5,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        location: 'battlefield',
        fromlocation: 'base',
        async handler() {
          const inFront = card.position?.inFront?.card;
          if (!inFront) return;
          if (!isMinion(inFront)) return;
          await inFront.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEngageTrait((game, card, space) => {
      const enemy = getEnemyInFront(card, space);
      if (!enemy) return 0;
      return evaluateDamage(game, card.player, enemy, new AbilityDamage(CONFIG.DAMAGE));
    })
  )
};
