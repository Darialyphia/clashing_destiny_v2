import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { battlefieldTargetRules, defaultCardArt, isMinion } from '../../../card-utils';
import {
  CARD_KINDS,
  CARD_LOCATIONS,
  CARD_SETS,
  CARD_SPEED,
  RARITIES
} from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { BattlefieldEffectModifier } from '../../../../modifier/modifiers/battlefield-effect.modifier';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import {
  BATTLEFIELD_ZONES,
  evaluateMinionsLeaving,
  evaluateMoveIntoExhaustion,
  getBattlefield,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

const CONFIG = {
  STUN: 2
};

// holds back allies too: only worth it when it keeps more influence away from the opponent
const evaluateSnowstorm = (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  const { player } = card;
  const minionsInBase = [...player.minions, ...player.opponent.minions].filter(
    minion => minion.location === CARD_LOCATIONS.BASE
  );
  return evaluateMinionsLeaving(game, player, zone, minionsInBase);
};

const makeSnowstormEffect = (game: Game, card: AnyCard, zone: BattlefieldZone) =>
  new BattlefieldEffectModifier('blinding-snowstorm', game, card, {
    name: 'Blinding Snowstorm',
    description: `Stun ${CONFIG.STUN} minions who move here this turn.`,
    icon: 'icons/keyword-stunned',
    mixins: [
      new GameEventModifierMixin(game, {
        eventName: GAME_EVENTS.CARD_AFTER_MOVE,
        filter: event =>
          isMinion(event.data.card) && event.data.to.position.zone === zone,
        async handler(event, modifier) {
          const minion = event.data.card as MinionCard;
          // another effect of this move may have destroyed it or moved it away already
          if (minion.location !== zone) return;

          await game.emit(
            GAME_EVENTS.CARD_EFFECT_TRIGGERED,
            new CardEffectTriggeredEvent({
              card: modifier.target,
              message: `Blinding Snowstorm stuns ${minion.blueprint.name}.`
            })
          );
          await minion.modifiers.add(
            new StunnedModifier(game, card, { amount: CONFIG.STUN })
          );
        }
      }),
      new AIEvaluationInterceptorMixin(game, {
        key: 'move',
        interceptor: (value, { player, minion, space }) =>
          space.position.zone === zone
            ? evaluateMoveIntoExhaustion(game, player, minion, value)
            : value
      }),
      new AIEvaluationInterceptorMixin(game, {
        key: 'commandment',
        // unless it can be played there directly, a minion has to move there first
        interceptor: (value, { minion, zone: scoredZone }) => {
          if (scoredZone !== zone || minion.location === zone) return value;
          return !minion.isOnBoard && minion.canBePlayedAt(zone) ? value : 0;
        }
      }),
      new UntilEndOfTurnModifierMixin(game)
    ]
  });

export const blindingSnowstorm: SpellBlueprint = {
  id: 'blinding-snowstorm',
  name: 'Blinding Snowstorm',
  description: dedent /*html*/ `
  Give target battlefield "<rt-keyword>Stun ${CONFIG.STUN}</rt-keyword> minions who move here this turn".
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/blinding-snowstorm'),
  sounds: {
    play: 'sfx_spell_kineticequilibrium'
  },
  fx: {
    play: spriteFx({
      cast: [{ type: 'light', color: '#3cffff', duration: 1000 }],
      applied: [
        { sprite: 'fx_bluewatersplash', animation: 'default' },
        { sprite: 'f6_flashfreeze', animation: 'appear' }
      ],
      applyTo: (...args) => [chosenBattlefield(...args)]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 4,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: game => battlefieldTargetRules.canPlay(game),
  getTargets: (game, card) =>
    battlefieldTargetRules.getTargets({
      game,
      card,
      label: 'Select a battlefield',
      canCancel: true,
      aiHints: {
        shouldPick: space =>
          evaluateSnowstorm(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    const zone = space.position.zone as BattlefieldZone;
    await getBattlefield(card.player, zone).sharedLocationCard?.modifiers.add(
      makeSnowstormEffect(game, card, zone)
    );
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateSnowstorm(game, card, zone)))
  )
};
