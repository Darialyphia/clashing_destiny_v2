import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import type { Player } from '../../../../player/player.entity';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { AI_SCORE, stats } from '../../../../ai/ai-score';
import {
  canStillAct,
  evaluateCommandmentGain,
  fromPerspectiveOf,
  getBattlefield
} from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  INFLUENCE_GAINED: 1
};

// its owner can choose to hold the minion back
const EXPECTED_ACTION_CHANCE = 0.75;

const isTarget = (minion: MinionCard) => minion.isOnBattlefield;

const makeBeamShock = (game: Game, card: AnyCard) => {
  const trigger = async (minion: MinionCard) => {
    const zone = minion.battlefield?.zone;
    if (!zone) return;

    await game.emit(
      GAME_EVENTS.CARD_EFFECT_TRIGGERED,
      new CardEffectTriggeredEvent({
        card: minion,
        message: `Beam Shock gives ${card.player.name} ${CONFIG.INFLUENCE_GAINED} influence.`
      })
    );
    await getBattlefield(card.player, zone).gainScore(CONFIG.INFLUENCE_GAINED);
  };

  // a flat estimate: projecting the battlefield would read the caster's hidden hand
  const adjust = (value: number, player: Player) =>
    value + fromPerspectiveOf(card.player, player, stats(CONFIG.INFLUENCE_GAINED));

  const beamShock: Modifier<MinionCard> = new Modifier<MinionCard>(
    'beam-shock',
    game,
    card,
    {
      name: 'Beam Shock',
      description: `When this minion attacks or scores this turn, ${card.player.name} gains ${CONFIG.INFLUENCE_GAINED} influence there.`,
      icon: 'icons/keyword-commandment-debuff',
      // several of them add up
      isUnique: false,
      mixins: [
        new GameEventModifierMixin<
          typeof GAME_EVENTS.AFTER_DECLARE_ATTACK_TARGET,
          MinionCard
        >(game, {
          eventName: GAME_EVENTS.AFTER_DECLARE_ATTACK_TARGET,
          filter: event => event.data.attacker.equals(beamShock.target),
          handler: () => trigger(beamShock.target)
        }),
        new GameEventModifierMixin<typeof GAME_EVENTS.AFTER_SCORE, MinionCard>(game, {
          eventName: GAME_EVENTS.AFTER_SCORE,
          filter: event => event.data.card.equals(beamShock.target),
          handler: () => trigger(beamShock.target)
        }),
        new UntilEndOfTurnModifierMixin(game),
        new RemoveOnLeaveBoardModifierMixin(game),
        new AIEvaluationInterceptorMixin<'score', MinionCard>(game, {
          key: 'score',
          interceptor: (value, { player, minion }) =>
            minion.equals(beamShock.target) ? adjust(value, player) : value
        }),
        new AIEvaluationInterceptorMixin<'attack', MinionCard>(game, {
          key: 'attack',
          interceptor: (value, { player, attacker }) =>
            attacker.equals(beamShock.target) ? adjust(value, player) : value
        })
      ]
    }
  );
  return beamShock;
};

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) => {
    const zone = target.battlefield?.zone;
    if (!zone || !canStillAct(target)) return AI_SCORE.PASS;
    return (
      evaluateCommandmentGain(game, card.player, zone, CONFIG.INFLUENCE_GAINED) *
      EXPECTED_ACTION_CHANCE
    );
  }
};

export const beamShock: SpellBlueprint<MinionCard> = {
  id: 'beam-shock',
  name: 'Beam Shock',
  description: dedent /*html*/ `
  Choose an enemy minion at a battlefield. This turn, when it attacks or scores, gain ${CONFIG.INFLUENCE_GAINED} influence there.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/beam-shock'),
  sounds: {
    play: 'sfx_neutral_alcuinloremaster_attack_impact'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_smoke2', animation: 'smokeground', offset: { x: 0, y: -70 } },
        {
          sprite: 'fx_f1_casterprojectile',
          animation: 'f1casterprojectile',
          offset: { x: 0, y: 60 },
          rotation: -90
        },
        { sprite: 'fx_impact', animation: 'impactorangebig', rotation: 90 }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleEnemyMinionTargetRules.canPlay(game, card, isTarget),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      predicate: isTarget,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isTarget
      ),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.modifiers.add(makeBeamShock(game, card));
  },
  aiHints: targetedSpellPersona(targeting)
};
