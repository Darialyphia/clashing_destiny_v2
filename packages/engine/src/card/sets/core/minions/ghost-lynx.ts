import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { onEngageTrait, getEnemyInFront } from '../../../../ai/minion-traits';
import { evaluateExhaust } from '../../../../ai/evaluation';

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
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // pushed back to its base, the enemy needs its move to come back: about as good as exhausting it
    onEngageTrait((game, card, space) => {
      const enemy = getEnemyInFront(card, space);
      if (!enemy) return 0;
      const hasRoomInBase = enemy.player.boardSide.base.some(space => space.isEmpty);
      return hasRoomInBase ? evaluateExhaust(game, card.player, enemy) : 0;
    })
  )
};
