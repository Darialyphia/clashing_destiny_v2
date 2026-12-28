import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { battlefieldTargetRules, defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { BattlefieldEffectModifier } from '../../../../modifier/modifiers/battlefield-effect.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import {
  BATTLEFIELD_ZONES,
  evaluateDamage,
  evaluateExhaust,
  getBattlefield,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 2
};

// a minion that can still walk back only loses time and a bit of health
const CAN_MOVE_BACK_VALUE_MODIFIER = 0.5;

const getMinionsHere = (card: AnyCard, zone: BattlefieldZone) => [
  ...getMinionsAt(card.player, zone),
  ...getMinionsAt(card.player.opponent, zone)
];

const getRetreatSpace = (minion: MinionCard) =>
  minion.player.boardSide.base.find(space => minion.canMoveTo(space));

// moves allies too: those count against it, unless they already acted
const evaluateTremor = (game: Game, card: AnyCard, zone: BattlefieldZone) =>
  getMinionsHere(card, zone)
    .filter(minion => minion.canMove && getRetreatSpace(minion))
    .reduce(
      (total, minion) =>
        total +
        evaluateExhaust(game, card.player, minion) *
          (minion.canMoveManually ? CAN_MOVE_BACK_VALUE_MODIFIER : 1),
      0
    );

const makeTremorEffect = (game: Game, card: AnyCard, zone: BattlefieldZone) =>
  new BattlefieldEffectModifier('tremor', game, card, {
    name: 'Tremor',
    description: `Minions who move here this turn take ${CONFIG.DAMAGE} damage.`,
    icon: 'icons/modifier-tremor',
    mixins: [
      new GameEventModifierMixin(game, {
        eventName: GAME_EVENTS.CARD_AFTER_MOVE,
        filter: event =>
          isMinion(event.data.card) && event.data.to.position.zone === zone,
        async handler(event, modifier) {
          const minion = event.data.card as MinionCard;
          // another effect of this move may have destroyed it already
          if (!minion.isOnBoard) return;

          await game.emit(
            GAME_EVENTS.CARD_EFFECT_TRIGGERED,
            new CardEffectTriggeredEvent({
              card: modifier.target,
              message: 'Tremor effect triggered'
            })
          );
          await minion.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
        }
      }),
      new AIEvaluationInterceptorMixin(game, {
        key: 'move',
        interceptor(value, { player, minion, space }) {
          if (space.position.zone !== zone) return value;
          const damage = new AbilityDamage(CONFIG.DAMAGE);
          const isDestroyed = damage.getFinalAmount(minion) >= minion.remainingHp;
          // it would not live to do anything there
          return (
            (isDestroyed ? Math.min(value, 0) : value) +
            evaluateDamage(game, player, minion, damage)
          );
        }
      }),
      new UntilEndOfTurnModifierMixin(game)
    ]
  });

export const tremor: SpellBlueprint = {
  id: 'tremor',
  name: 'Tremor',
  description: dedent /*html*/ `
  Move all minions at target battlefield to their base and give it "Minions who move here this turn take ${CONFIG.DAMAGE} damage".
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/tremor'),
  sounds: {
    play: 'sfx_spell_disintegrate'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f5_tremor', animation: 'default' },
        { type: 'light', color: '#00ff7f', duration: 2560 },
        { sprite: 'fx_smoke2', animation: 'smokeground', offset: { x: 0, y: -25 } }
      ],
      castAt: chosenBattlefield
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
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
          evaluateTremor(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    const zone = space.position.zone as BattlefieldZone;
    for (const minion of getMinionsHere(card, zone)) {
      // the effects of the other ones moving may have moved or destroyed it already
      if (minion.location !== zone) continue;
      const destination = getRetreatSpace(minion);
      if (!minion.canMove || !destination) continue;
      await minion.moveToSpace(destination);
    }

    await getBattlefield(card.player, zone).sharedLocationCard?.modifiers.add(
      makeTremorEffect(game, card, zone)
    );
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateTremor(game, card, zone)))
  )
};
