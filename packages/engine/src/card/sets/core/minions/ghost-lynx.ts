import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { FACTION_IDS } from '../../../factions/factions';

export const ghostLynx: MinionBlueprint = {
  id: 'ghost-lynx',
  name: 'Ghost Lynx',
  description: dedent /*html*/ `
  <rt-trigger>On Engage</rt-trigger> Move the enemy minion in front of me to its base.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/ghost_lynx'),
  sounds: {
    play: 'sfx_spell_diretidefrenzy',
    attack: 'sfx_neutral_xho_attack_swing',
    dealDamage: 'sfx_neutral_xho_attack_impact',
    takeDamage: 'sfx_neutral_xho_hit',
    death: 'sfx_neutral_xho_death'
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
  atk: 2,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        location: 'battlefield',
        fromlocation: 'base',
        async handler() {
          const inFront = card.position?.inFront?.card;
          if (!inFront || !isMinion(inFront) || !inFront.isEnemy(card)) return;

          const destination = inFront.player.boardSide.base.find(space => space.isEmpty);
          if (!destination) return;

          // Rooted minions can't be moved: moveToSpace does nothing for them
          await inFront.moveToSpace(destination);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    shouldScore: () => 1,
    getThreatScore: () => 1
  }
};
