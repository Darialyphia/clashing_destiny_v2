import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  noTargets,
  singleEnemyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import type { Player } from '../../../../player/player.entity';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CombatDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import { evaluateDamage, predictCombat } from '../../../../ai/evaluation';
import { secretSpriteFx } from '../../../sprite-fx';

const isVictimOf = (attacker: MinionCard) => (minion: MinionCard) =>
  !minion.equals(attacker) && minion.location === attacker.location;

// both fighters are enemies: the retaliation is worth something too
const evaluateBetrayal = (
  game: Game,
  player: Player,
  attacker: MinionCard,
  victim: MinionCard
) => {
  const { damageToAttacker } = predictCombat(attacker, victim);
  return (
    evaluateDamage(game, player, victim, new CombatDamage(attacker, victim)) +
    (damageToAttacker > 0
      ? evaluateDamage(game, player, attacker, new CombatDamage(victim, attacker))
      : 0)
  );
};

export const betrayal = defineSecretBlueprint({
  id: 'betrayal',
  name: 'Betrayal',
  description: dedent /*html*/ `
  When an enemy minion declares an attack at this battlefield, it attacks another enemy minion here of your choice instead.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/betrayal'),
  sounds: {
    play: 'sfx_neutral_windstopper_attack_impact'
  },
  fx: {
    trigger: secretSpriteFx({
      cast: [
        {
          sprite: 'fx_f4_nethersummoning',
          animation: 'default',
          offset: { x: 0, y: 12.5 }
        },
        { type: 'light', color: '#ff00ff', duration: 3120 },
        { sprite: 'fx_f4_darkseed', animation: 'default', offset: { x: 0, y: 37.5 } }
      ],
      castAt: (_game, _card, event) => event.data.attacker
    })
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: noTargets,
  async onInit() {},
  trigger: {
    eventName: GAME_EVENTS.AFTER_DECLARE_ATTACK_TARGET,
    filter(game, card, event) {
      const { attacker } = event.data;
      return (
        attacker.isEnemy(card) &&
        attacker.location === card.location &&
        singleEnemyMinionTargetRules.canPlay(game, card, isVictimOf(attacker))
      );
    }
  },
  async onTrigger(game, card, event) {
    const { attacker } = event.data;
    const result = await singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      label: `Select the minion ${attacker.blueprint.name} will attack`,
      predicate: isVictimOf(attacker),
      canCancel: false,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isVictimOf(attacker)
      ),
      aiHints: {
        // always above passing: the choice is mandatory
        shouldPick: victim =>
          1 + evaluateBetrayal(game, card.player, attacker, victim as MinionCard)
      }
    });
    if (result.cancelled) return;
    const [victim] = result.result.cards;
    if (!victim) return;

    game.combatSystem.changeTarget(victim);
  },
  // needs an ally there to bait an enemy that has another one next to it
  aiHints: secretPersona((game, card, zone) => {
    if (!card.player.minions.some(ally => ally.location === zone)) return 0;

    const enemiesHere = card.player.enemyMinions.filter(enemy => enemy.location === zone);
    return Math.max(
      0,
      ...enemiesHere.flatMap(attacker =>
        enemiesHere
          .filter(isVictimOf(attacker))
          .map(victim => evaluateBetrayal(game, card.player, attacker, victim))
      )
    );
  })
});
