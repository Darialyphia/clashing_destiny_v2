import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { summonDervish } from '../../../dervish-utils';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { Modifier } from '../../../../modifier/modifier.entity';
import { StructureModifier } from '../../../../modifier/modifiers/structure.modifier';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { AI_SCORE } from '../../../../ai/ai-score';
import {
  evaluateDestroy,
  evaluateMinionSummoned,
  evaluateRecurringEffect
} from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { windDervish } from '../minions/wind-dervish';
import { spriteFx } from '../../../sprite-fx';

const CURSE_ID = 'rashas-curse';

// the more a minion matters to its owner, the more it is needed to attack and score
const TARGET_THREAT_SHARE = 0.1;

// null when there is no room, or the minion has since joined the player who cursed it
const getSummonSpace = (card: AnyCard, minion: MinionCard) => {
  const space = minion.position?.inFront;
  return space?.isEmpty && space.player.equals(card.player) ? space : null;
};

const evaluateDervish = (card: AnyCard) =>
  evaluateMinionSummoned(card.player, card.player, windDervish, { thisTurnOnly: true });

const makeCurse = (game: Game, card: AnyCard) => {
  const trigger = async (minion: MinionCard) => {
    const space = getSummonSpace(card, minion);
    if (!space) return;

    await game.emit(
      GAME_EVENTS.CARD_EFFECT_TRIGGERED,
      new CardEffectTriggeredEvent({
        card: minion,
        message: `Rasha's Curse summons a Wind Dervish in front of ${minion.blueprint.name}.`
      })
    );
    await summonDervish(card, space);
  };

  // acting hands a Dervish to the player who cursed the minion
  const deter = (value: number, minion: MinionCard) =>
    getSummonSpace(card, minion) ? value - evaluateDervish(card) : value;

  const curse: Modifier<MinionCard> = new Modifier<MinionCard>(CURSE_ID, game, card, {
    name: "Rasha's Curse",
    description:
      'After this minion attacks or scores, a Wind Dervish is summoned in front of it.',
    icon: 'icons/keyword-hexed',
    isUnique: true,
    mixins: [
      new GameEventModifierMixin<typeof GAME_EVENTS.AFTER_RESOLVE_COMBAT, MinionCard>(
        game,
        {
          eventName: GAME_EVENTS.AFTER_RESOLVE_COMBAT,
          filter: event => event.data.attacker.equals(curse.target),
          handler: event => trigger(event.data.attacker)
        }
      ),
      new GameEventModifierMixin<typeof GAME_EVENTS.AFTER_SCORE, MinionCard>(game, {
        eventName: GAME_EVENTS.AFTER_SCORE,
        filter: event => event.data.card.equals(curse.target),
        handler: () => trigger(curse.target)
      }),
      new RemoveOnLeaveBoardModifierMixin(game),
      new AIEvaluationInterceptorMixin<'score', MinionCard>(game, {
        key: 'score',
        interceptor: (value, { minion }) =>
          minion.equals(curse.target) ? deter(value, minion) : value
      }),
      new AIEvaluationInterceptorMixin<'attack', MinionCard>(game, {
        key: 'attack',
        interceptor: (value, { attacker }) =>
          attacker.equals(curse.target) ? deter(value, attacker) : value
      })
    ]
  });
  return curse;
};

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleEnemyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) => {
    // a second curse does nothing, and a Structure never attacks
    if (target.modifiers.has(CURSE_ID) || target.modifiers.has(StructureModifier)) {
      return AI_SCORE.PASS;
    }
    return (
      evaluateRecurringEffect(game, evaluateDervish(card)) +
      evaluateDestroy(game, card.player, target) * TARGET_THREAT_SHARE
    );
  }
};

export const rashasCurse: SpellBlueprint<MinionCard> = {
  id: 'rashas-curse',
  name: "Rasha's Curse",
  description: dedent /*html*/ `
  Give an enemy minion:
  "after I attack or score, summon a <rt-card>Wind Dervish</rt-card> in front of me."
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/rashas-curse'),
  sounds: {
    play: 'sfx_spell_entropicdecay'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_blueplasma_vertical', animation: 'default' },
        { sprite: 'fx_f3_rashascurse', animation: 'default', offset: { x: 0, y: 100 } },
        { type: 'light', color: '#ff9600', duration: 2080 },
        { sprite: 'fx_explosionblue', animation: 'ground', offset: { x: 0, y: -11.25 } }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 2,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleEnemyMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.modifiers.add(makeCurse(game, card));
  },
  aiHints: targetedSpellPersona(targeting)
};
