import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import type { BoardSpace } from '../../../../board/board-space.entity';
import { battlefieldTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import type { Player } from '../../../../player/player.entity';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { ChannelModifier } from '../../../../modifier/modifiers/channel.modifier';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import {
  BATTLEFIELD_ZONES,
  canStillAct,
  evaluateCommandmentGain,
  evaluateRecurringEffect,
  fromPerspectiveOf,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  INFLUENCE_STOLEN: 1
};

// what the opponent loses closes the gap as much as what the player gains
const STEAL_SWING = CONFIG.INFLUENCE_STOLEN * 2;

const getZone = (space: BoardSpace) => space.position.zone as BattlefieldZone;

const isTarget =
  (card: AnyCard) =>
  ({ space }: { space: BoardSpace }) =>
    getMinionsAt(card.player, getZone(space)).length > 0;

const evaluateChannels = (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  const evaluateSteals = (minions: MinionCard[]) =>
    evaluateCommandmentGain(
      game,
      card.player,
      zone,
      // a minion that channels gives up scoring, but staying ready is always worth something
      minions.reduce(
        (total, minion) => total + Math.max(1, STEAL_SWING - minion.commandment),
        0
      )
    );
  const allies = getMinionsAt(card.player, zone);
  const perTurn = evaluateSteals(allies);
  // the exhausted ones only start next turn
  return (
    evaluateSteals(allies.filter(canStillAct)) +
    evaluateRecurringEffect(game, perTurn) -
    perTurn
  );
};

// attacking or scoring exhausts the minion: it gives up the steal this turn
const giveUpChannel = (
  game: Game,
  value: number,
  minion: MinionCard,
  perspective: Player
) => {
  const zone = minion.battlefield?.zone;
  if (!zone || minion.isExhausted) return value;
  const steal = evaluateCommandmentGain(game, minion.player, zone, STEAL_SWING);
  return value - fromPerspectiveOf(minion.player, perspective, steal);
};

export const earthSphere: SpellBlueprint = {
  id: 'earth-sphere',
  name: 'Earth Sphere',
  description: dedent /*html*/ `
  Give your minions at target battlefield "<rt-keyword>Channel</rt-keyword>: Steal ${CONFIG.INFLUENCE_STOLEN} influence here."
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/earth-sphere'),
  sounds: {
    play: 'sfx_neutral_spelljammer_attack_swing'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_f5_earthsphere', animation: 'default', reverse: true },
        { type: 'light', color: '#00ff7d', duration: 2480 },
        { type: 'distortion', shape: 'vortex', radius: 75, duration: 2000 }
      ],
      applyTo: (_game, card, { spaces: [space] }) =>
        space ? getMinionsAt(card.player, getZone(space)) : []
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (game, card) => battlefieldTargetRules.canPlay(game, isTarget(card)),
  getTargets: (game, card) =>
    battlefieldTargetRules.getTargets({
      game,
      card,
      label: 'Select a battlefield',
      predicate: isTarget(card),
      canCancel: true,
      aiHints: { shouldPick: space => evaluateChannels(game, card, getZone(space)) }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    for (const minion of getMinionsAt(card.player, getZone(space))) {
      await minion.modifiers.add(
        new ChannelModifier<MinionCard>('earth-sphere-channel', game, card, {
          beforeScoring: true,
          async handler() {
            const { battlefield } = minion;
            if (!battlefield) return;
            await battlefield.opponentBattlefield.loseScore(CONFIG.INFLUENCE_STOLEN);
            await battlefield.gainScore(CONFIG.INFLUENCE_STOLEN);
          },
          mixins: [
            new RemoveOnLeaveBoardModifierMixin(game),
            new AIEvaluationInterceptorMixin<'score', MinionCard>(game, {
              key: 'score',
              interceptor: (value, { player, minion: scorer }) =>
                scorer.equals(minion) ? giveUpChannel(game, value, minion, player) : value
            }),
            new AIEvaluationInterceptorMixin<'attack', MinionCard>(game, {
              key: 'attack',
              interceptor: (value, { player, attacker }) =>
                attacker.equals(minion)
                  ? giveUpChannel(game, value, minion, player)
                  : value
            })
          ]
        })
      );
    }
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateChannels(game, card, zone)))
  )
};
