import dedent from 'dedent';
import { evaluateStatBuff } from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { EmpoweredModifier } from '../../../../modifier/modifiers/empowered.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import type { PlayerPredictEvent } from '../../../../player/player.events';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, formatStatsBuff, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  BUFF: { cmd: 1, atk: 0, hp: 1 }
};

// the other end of turn effects come first: the predictions they make count
const AFTER_END_OF_TURN_EFFECTS_PRIORITY = -1;

const isEmpowered = (card: MinionCard) => card.modifiers.has(EmpoweredModifier);

const getAlliesHere = (card: MinionCard) =>
  card.player.minions.filter(
    minion => !minion.equals(card) && minion.location === card.location
  );

/**
 * to be read at the end of the turn: the turn count has already gone up by then,
 * so the events of the turn that is ending are looked up from its start instead
 */
const hasPredictedThisTurn = (game: Game, card: MinionCard) => {
  const events = card.player.eventTracker.getEventsSince(
    game.turnSystem.elapsedTurns - 1
  );
  const turnStart = events.findLastIndex(
    event => event.data.eventName === GAME_EVENTS.TURN_START
  );
  return events
    .slice(turnStart + 1)
    .some(
      event =>
        event.data.eventName === GAME_EVENTS.PLAYER_AFTER_PREDICT &&
        (event.data.event as PlayerPredictEvent).data.player.equals(card.player)
    );
};

const evaluateBuff = (game: Game, card: MinionCard) =>
  getAlliesHere(card).reduce(
    (total, ally) => total + evaluateStatBuff(game, card.player, ally, CONFIG.BUFF),
    0
  );

export const owlbeastSage: MinionBlueprint = {
  id: 'owlbeast-sage',
  name: 'Owlbeast Sage',
  description: dedent /*html*/ `
  <rt-timing>End of turn</rt-timing> If you have <rt-keyword>Predicted</rt-keyword> this turn, <rt-keyword>Empower</rt-keyword> me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/ownbeast-sage'),
  sounds: {
    play: 'sfx_unit_deploy_1',
    attack: 'sfx_neutral_arcanelimiter_attack_impact',
    dealDamage: 'sfx_f4_engulfingshadow_hit',
    takeDamage: 'sfx_f4_engulfingshadow_attack_impact',
    death: 'sfx_f4_engulfingshadow_death'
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
  commandment: 2,
  canPlay: () => true,
  abilities: [
    {
      id: 'owlbeast-sage-ability',
      label: 'Share Wisdom',
      description: `<rt-keyword>Disempower</rt-keyword> me to give my allies at the same location as me ${formatStatsBuff(CONFIG.BUFF)}, then ready me.`,
      manaCost: 0,
      canUse: (_game, card) => isEmpowered(card) && getAlliesHere(card).length > 0,
      getTargets: noTargets,
      async onResolve(game, card) {
        await card.modifiers.remove(EmpoweredModifier);
        for (const ally of getAlliesHere(card)) {
          await ally.modifiers.add(
            new SimpleStatsBuffModifier<MinionCard>('owlbeast-sage-buff', game, card, {
              ...CONFIG.BUFF,
              name: 'Owlbeast Sage'
            })
          );
        }
        await card.wakeUp();
      },
      // waiting for more allies to join is not evaluated
      aiHints: { shouldUse: evaluateBuff }
    }
  ],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('owlbeast-sage-empower', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.TURN_END,
            priority: AFTER_END_OF_TURN_EFFECTS_PRIORITY,
            filter: () => !isEmpowered(card) && hasPredictedThisTurn(game, card),
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Owlbeast Sage is empowered.'
                })
              );
              await card.modifiers.add(new EmpoweredModifier(game, card));
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    // destroying it while Empowered denies the buff; predicting to Empower it is not evaluated
    getAbilityThreat: (game, card, base) =>
      isEmpowered(card) ? base + evaluateBuff(game, card) : base
  })
};
