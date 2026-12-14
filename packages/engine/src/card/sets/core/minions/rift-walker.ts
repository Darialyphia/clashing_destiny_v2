import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import type { Game } from '../../../../game/game';
import { FACTION_IDS } from '../../../factions/factions';

/**
 * A Location sits on the battlefield of the player who owns it, so each one moves to the
 * other battlefield of its own owner. Like the rotation, the moved Locations are played again.
 */
const swapLocations = async (game: Game) => {
  const { player1, player2 } = game.playerSystem;
  const left =
    player1.boardSide.leftBattlefield.locationCard ??
    player2.boardSide.leftBattlefield.locationCard;
  const right =
    player1.boardSide.rightBattlefield.locationCard ??
    player2.boardSide.rightBattlefield.locationCard;
  if (!left || !right) return;

  left.removeFromCurrentLocation();
  right.removeFromCurrentLocation();
  left.player.boardSide.rightBattlefield.locationCard = left;
  right.player.boardSide.leftBattlefield.locationCard = right;

  await left.play();
  await right.play();
};

export const riftWalker: MinionBlueprint = {
  id: 'rift-walker',
  name: 'Rift Walker',
  description: dedent /*html*/ `
  <rt-trigger>On Engage</rt-trigger> Swap the two Locations.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/rift-walker'),
  sounds: {
    play: 'sfx_neutral_prophetofthewhite_hit',
    attack: 'sfx_neutral_firestarter_attack_swing',
    dealDamage: 'sfx_neutral_firestarter_impact',
    takeDamage: 'sfx_neutral_firestarter_hit',
    death: 'sfx_neutral_alcuinloremaster_death'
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
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        location: 'battlefield',
        fromlocation: 'base',
        async handler() {
          await swapLocations(game);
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
