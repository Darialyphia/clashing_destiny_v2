import dedent from 'dedent';
import { evaluateStun } from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { getEnemyInFront, onEngageTrait } from '../../../../ai/minion-traits';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  STUN: 2
};

export const iceElemental: MinionBlueprint = {
  id: 'ice-elemental',
  name: 'Glacial Elemental',
  description: dedent /*html*/ `
  <rt-trigger>On Engage</rt-trigger> <rt-keyword>Stun ${CONFIG.STUN}</rt-keyword> the minion in front of me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/ice-elemental'),
  sounds: {
    play: 'sfx_spell_amplification',
    attack: 'sfx_f6_snowelemental_attack_swing',
    dealDamage: 'sfx_f6_snowelemental_hit',
    takeDamage: 'sfx_f6_snowelemental_attack_impact',
    death: 'sfx_f6_snowelemental_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 2,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        fromlocation: 'base',
        location: 'battlefield',
        async handler() {
          const enemy = card.position && getEnemyInFront(card, card.position);
          if (!enemy) return;

          await enemy.modifiers.add(
            new StunnedModifier(game, card, { amount: CONFIG.STUN })
          );
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEngageTrait((game, card, space) => {
      const enemy = getEnemyInFront(card, space);
      return enemy ? evaluateStun(game, card.player, enemy, CONFIG.STUN) : 0;
    })
  )
};
