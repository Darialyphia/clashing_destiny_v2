import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { KEYWORDS } from '../../../card-keywords';
import { battlefieldTargetRules, defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { BattlefieldEffectModifier } from '../../../../modifier/modifiers/battlefield-effect.modifier';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import {
  BATTLEFIELD_ZONES,
  canStillAct,
  evaluateCommandmentGain,
  getBattlefield,
  getCommandmentAt,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

// the ones holding the battlefield: Structures (Eggs...) do not scare anyone
const getReadyAllies = (card: AnyCard, zone: BattlefieldZone) =>
  getMinionsAt(card.player, zone).filter(
    minion =>
      !minion.isExhausted && !minion.keywordManager.keywords.includes(KEYWORDS.STRUCTURE)
  );

const getBlockedEnemies = (card: AnyCard, zone: BattlefieldZone) =>
  getMinionsAt(card.player.opponent, zone).filter(canStillAct);

const evaluateBellow = (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  const readyAllies = getReadyAllies(card, zone);
  if (!readyAllies.length) return 0;

  const blocked = getBlockedEnemies(card, zone).reduce(
    (total, enemy) => total + getCommandmentAt(game, card.player, enemy, zone),
    0
  );
  // one of them has to stay ready, so it does not score either
  const givenUp = Math.min(...readyAllies.map(ally => ally.commandment));
  return evaluateCommandmentGain(game, card.player, zone, blocked - givenUp);
};

const makeBellowEffect = (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  // read when it matters rather than when the minions change: they get exhausted without any event after it
  const isActive = () => getReadyAllies(card, zone).length > 0;
  const isBlocked = (candidate: AnyCard) =>
    isMinion(candidate) &&
    candidate.location === zone &&
    candidate.player.equals(card.player.opponent);

  // what exhausting the last ready ally here gives back to the opponent
  const evaluateRelease = (minion: MinionCard) => {
    const readyAllies = getReadyAllies(card, zone);
    if (readyAllies.length !== 1 || !readyAllies[0].equals(minion)) return 0;
    const released = getBlockedEnemies(card, zone).reduce(
      (total, enemy) => total + enemy.commandment,
      0
    );
    return evaluateCommandmentGain(game, card.player, zone, released);
  };

  return new BattlefieldEffectModifier('bellow', game, card, {
    name: 'Bellow',
    description: `This turn, ${card.player.opponent.name}'s minions cannot score here while ${card.player.name} has a ready non-Structure minion here.`,
    icon: 'icons/keyword-fearsome',
    mixins: [
      new CardAuraModifierMixin<MinionCard>(game, card, {
        isElligible: isBlocked,
        getModifiers: () => [
          new Modifier<MinionCard>('bellow-blocked', game, card, {
            name: 'Bellow',
            description:
              'I cannot score this turn while my opponent has a ready non-Structure minion here.',
            icon: 'icons/keyword-cannot',
            mixins: [
              new MinionInterceptorModifierMixin(game, {
                key: 'canScore',
                interceptor: value => value && !isActive()
              })
            ]
          })
        ]
      }),
      new AIEvaluationInterceptorMixin(game, {
        key: 'commandment',
        interceptor: (value, { minion, zone: scoredZone }) =>
          scoredZone === zone && minion.player.equals(card.player.opponent) && isActive()
            ? 0
            : value
      }),
      new AIEvaluationInterceptorMixin(game, {
        key: 'score',
        interceptor: (value, { minion }) => value - evaluateRelease(minion)
      }),
      new AIEvaluationInterceptorMixin(game, {
        key: 'attack',
        interceptor: (value, { attacker }) => value - evaluateRelease(attacker)
      }),
      new UntilEndOfTurnModifierMixin(game)
    ]
  });
};

export const bellow: SpellBlueprint = {
  id: 'bellow',
  name: 'Bellow',
  description: dedent /*html*/ `
  This turn, enemy minions at target battlefield cannot score while you have a ready non-<rt-keyword>Structure</rt-keyword> minion here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/bellow'),
  sounds: {
    play: 'sfx_neutral_windstopper_attack_impact'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f5_flashreincarnation',
          animation: 'default',
          offset: { x: 0, y: 45 }
        },
        { type: 'light', color: '#00ff7f', duration: 1920 }
      ],
      castAt: chosenBattlefield
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 1,
  level: 2,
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
          evaluateBellow(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    const zone = space.position.zone as BattlefieldZone;
    await getBattlefield(card.player, zone).sharedLocationCard?.modifiers.add(
      makeBellowEffect(game, card, zone)
    );
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateBellow(game, card, zone)))
  )
};
