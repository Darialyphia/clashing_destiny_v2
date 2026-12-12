import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';

export const purgatos: MinionBlueprint = {
  id: 'purgatos',
  name: 'Purgatos',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Destroy all damaged minions.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/purgatos'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_neutral_dancingblades_attack_swing',
    dealDamage: 'sfx_neutral_golemdragonbone_impact',
    takeDamage: 'sfx_neutral_dancingblades_hit',
    death: 'sfx_neutral_golemdragonbone_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 7,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const targets = [...card.player.enemyMinions, ...card.player.minions].filter(
            minion => minion.remainingHp < minion.maxHp
          );
          for (const target of targets) {
            await target.destroy(card);
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    getThreatScore: () => 1
  }
};
