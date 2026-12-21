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
import { AbilityDamage, splitDamage } from '../../../../utils/damage';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import {
  BATTLEFIELD_ZONES,
  evaluateAoeDamage,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getHatchling } from '../../../egg-utils';

const CONFIG = {
  DAMAGE: 2
};

const getEnemiesAt = (card: MinionCard, zone: string | null | undefined) =>
  card.player.enemyMinions.filter(enemy => enemy.location === zone);

// the damage evaluation reads the threat of the enemies, so two quillbeasts facing each other
// would evaluate each other forever
let isEvaluating = false;

/**
 * what its Eggs hatching is worth with the quillbeast at a location: nothing outside a battlefield
 * the split is random: each hatch is worth what a single enemy taking all the damage is, on average
 */
const evaluateHatchesAt = (
  game: Game,
  card: MinionCard,
  zone: string | null | undefined
) => {
  if (isEvaluating || !BATTLEFIELD_ZONES.includes(zone as BattlefieldZone)) return 0;
  const enemies = getEnemiesAt(card, zone);
  const eggs = card.player.minions.filter(minion => getHatchling(minion)).length;
  if (!enemies.length || !eggs) return 0;

  isEvaluating = true;
  try {
    const perHatch =
      evaluateAoeDamage(
        game,
        card.player,
        () => new AbilityDamage(CONFIG.DAMAGE),
        enemies
      ) / enemies.length;
    return perHatch * eggs;
  } finally {
    isEvaluating = false;
  }
};

export const catalystQuillbeast: MinionBlueprint = {
  id: 'catalyst-quillbeast',
  name: 'Catalyst Quillbeast',
  description: dedent /*html*/ `
  <rt-location locations=battlefield></rt-location> When one of your <rt-card>Eggs</rt-card> hatches, deal ${CONFIG.DAMAGE} damage randomly split among enemies here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/catalyst-quillbeast'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_dragonlark_attack_impact',
    dealDamage: 'sfx_neutral_serpenti_attack_impact',
    takeDamage: 'sfx_neutral_serpenti_hit',
    death: 'sfx_neutral_serpenti_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('catalyst-quillbeast', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.MINION_HATCHED,
            filter: event => event.data.card.isAlly(card),
            async handler() {
              const enemies = getEnemiesAt(card, card.location);
              if (!enemies.length) return;

              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: `Catalyst Quillbeast deals ${CONFIG.DAMAGE} damage split among enemies.`
                })
              );
              await splitDamage(game, card, enemies, CONFIG.DAMAGE);
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    getAbilityThreat: (game, card, base) =>
      base + evaluateHatchesAt(game, card, card.location),
    shouldMove: (game, card, space, base) =>
      base +
      evaluateHatchesAt(game, card, space.position.zone) -
      evaluateHatchesAt(game, card, card.location)
  })
};
