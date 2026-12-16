import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import {
  onMoveTrait,
  getMinionsAt,
  type MinionTargeting
} from '../../../../ai/minion-traits';
import { evaluateDamage, type BattlefieldZone } from '../../../../ai/evaluation';
import { pickTarget } from '../../../../ai/targeting';
import type { Game } from '../../../../game/game';

const CONFIG = {
  DAMAGE: 1
};

const evaluateHit = (game: Game, card: MinionCard, target: MinionCard) =>
  evaluateDamage(game, card.player, target, new AbilityDamage(CONFIG.DAMAGE));

const hit: MinionTargeting = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(
      game,
      card,
      minion => minion.location === card.location
    ),
  evaluate: evaluateHit
};

export const heartseeker: MinionBlueprint = {
  id: 'heartseeker',
  name: 'Heartseeker',
  description: dedent /*html*/ `
  <rt-trigger>On Engage</rt-trigger> Deal ${CONFIG.DAMAGE} damage to an enemy minion here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/heartseeker'),
  sounds: {
    play: 'sfx_spell_deathstrikeseal',
    attack: 'sfx_f1_windbladecommander_attack_swing',
    dealDamage: 'sfx_f1_windbladecommander_attack_impact',
    takeDamage: 'sfx_f1_windbladecommander_hit',
    death: 'sfx_neutral_gambitgirl_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 1,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        location: 'battlefield',
        async handler() {
          const predicate = (minion: MinionCard) => minion.location === card.location;
          if (!singleEnemyMinionTargetRules.canPlay(game, card, predicate)) return;

          const result = await singleEnemyMinionTargetRules.getTargets({
            game,
            card,
            label: `Select an enemy minion to deal ${CONFIG.DAMAGE} damage to`,
            predicate,
            aiHints: {
              shouldPick: pickTarget(hit)
            },
            timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
              game,
              card,
              predicate
            )
          });
          if (result.cancelled) return;

          const target = result.result.cards[0];
          if (!target) return;
          await target.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // the targets are the enemies at the destination, where the minion is not yet
    onMoveTrait(
      (game, card, space) =>
        Math.max(
          0,
          ...getMinionsAt(card.player.opponent, space.position.zone as BattlefieldZone)
            .filter(enemy => enemy.canBeTargeted(card))
            .map(enemy => evaluateHit(game, card, enemy))
        ),
      { to: 'battlefield' }
    )
  )
};
