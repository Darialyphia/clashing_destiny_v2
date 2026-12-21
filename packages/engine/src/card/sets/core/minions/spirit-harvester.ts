import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt } from '../../../card-utils';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import {
  BATTLEFIELD_ZONES,
  evaluateAoeDamage,
  evaluateRecurringEffect,
  type BattlefieldZone
} from '../../../../ai/evaluation';

const CONFIG = {
  DAMAGE: 1
};

// the damage evaluation reads the threat of the enemies, so two harvesters facing each other
// would evaluate each other forever
let isEvaluating = false;

/**
 * what one end of turn is worth with the harvester at a location: nothing outside a battlefield
 */
const evaluateHarvestAt = (
  game: Game,
  card: MinionCard,
  zone: string | null | undefined
) => {
  if (isEvaluating || !BATTLEFIELD_ZONES.includes(zone as BattlefieldZone)) return 0;
  const enemies = card.player.enemyMinions.filter(enemy => enemy.location === zone);
  isEvaluating = true;
  try {
    return evaluateAoeDamage(
      game,
      card.player,
      () => new AbilityDamage(CONFIG.DAMAGE),
      enemies
    );
  } finally {
    isEvaluating = false;
  }
};

export const spiritHarvester: MinionBlueprint = {
  id: 'spirit-harvester',
  name: 'Spirit Harvester',
  description: dedent /*html*/ `
  <rt-timing>End of turn</rt-timing> Deal ${CONFIG.DAMAGE} damage to all enemy minions here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/spirit-harvester'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_neutral_shieldoracle_attack_swing',
    dealDamage: 'sfx_f5_vindicator_attack_impact',
    takeDamage: 'sfx_neutral_serpenti_hit',
    death: 'sfx_f5_vindicator_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 5,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 6,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('spirit-harvester', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.TURN_END,
            async handler() {
              const enemies = card.player.enemyMinions.filter(
                enemy => enemy.location === card.location
              );
              if (!enemies.length) return;

              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: `Spirit Harvester deals ${CONFIG.DAMAGE} damage to all enemy minions here.`
                })
              );
              for (const enemy of enemies) {
                await enemy.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
              }
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    // it harvests every turn it stays on a battlefield
    getAbilityThreat: (game, card, base) =>
      base + evaluateRecurringEffect(game, evaluateHarvestAt(game, card, card.location)),
    shouldMove: (game, card, space, base) =>
      base +
      evaluateHarvestAt(game, card, space.position.zone) -
      evaluateHarvestAt(game, card, card.location)
  })
};
