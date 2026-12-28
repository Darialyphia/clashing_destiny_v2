import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { battlefieldTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { AnyCard } from '../../../entities/card.entity';
import type { LocationCard } from '../../../entities/location.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { BattlefieldEffectModifier } from '../../../../modifier/modifiers/battlefield-effect.modifier';
import { stats } from '../../../../ai/ai-score';
import {
  BATTLEFIELD_ZONES,
  getBattlefield,
  isLastTurn,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

const CONFIG = {
  MAX_INFLUENCE: 3
};

// influence that is there before anyone acts: worth as much as the mana scoring it would take
const VALUE_PER_INFLUENCE = stats(2);

const evaluateJudgment = (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  if (isLastTurn(game)) return 0;
  const { commandmentScore, opponentCommandmentScore } = getBattlefield(
    card.player,
    zone
  );
  const lead = Math.max(0, commandmentScore - opponentCommandmentScore);
  return Math.min(CONFIG.MAX_INFLUENCE, lead) * VALUE_PER_INFLUENCE;
};

// two of them on the same battlefield add up
const makeJudgmentEffect = (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  const { player } = card;
  let influenceKept = 0;

  return new BattlefieldEffectModifier('lasting-judgment', game, card, {
    name: 'Lasting Judgment',
    description: `If ${player.name} wins this battlefield this turn, they start the next turn with influence here equal to their lead, up to ${CONFIG.MAX_INFLUENCE}.`,
    icon: 'icons/keyword-commandment-buff',
    isUnique: false,
    mixins: [
      new GameEventModifierMixin(game, {
        eventName: GAME_EVENTS.BATTLEFIELD_SCORED,
        filter: event =>
          event.data.battledield.zone === zone && event.data.winner.player.equals(player),
        handler(event) {
          influenceKept = Math.min(
            CONFIG.MAX_INFLUENCE,
            event.data.winner.score - event.data.loser.score
          );
        }
      }),
      // the influence of every battlefield is reset first, and the Locations rotate after
      new GameEventModifierMixin<typeof GAME_EVENTS.TURN_START, LocationCard>(game, {
        eventName: GAME_EVENTS.TURN_START,
        priority: -1,
        async handler(_event, modifier) {
          const location = modifier.target;
          await modifier.remove();
          if (influenceKept <= 0) return;

          await game.emit(
            GAME_EVENTS.CARD_EFFECT_TRIGGERED,
            new CardEffectTriggeredEvent({
              card: location,
              message: `${player.name} keeps ${influenceKept} influence with Lasting Judgment.`
            })
          );
          await getBattlefield(player, zone).gainScore(influenceKept);
        }
      })
    ]
  });
};

export const lastingJudgment: SpellBlueprint = {
  id: 'lasting-judgment',
  name: 'Lasting Judgment',
  description: dedent /*html*/ `
  If you win target battlefield this turn, you start the next turn with influence there equal to your lead, up to ${CONFIG.MAX_INFLUENCE}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/lasting-judgement'),
  sounds: {
    play: 'sfx_spell_lastingjudgement'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f1_lasting_judgment',
          animation: 'default',
          offset: { x: 0, y: 60 }
        },
        { type: 'light', color: '#ffa03c', duration: 1920 },
        {
          sprite: 'fx_martyrdom',
          animation: 'default',
          offset: { x: 0, y: 11.25 },
          additive: true
        }
      ],
      castAt: chosenBattlefield
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 3,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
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
          evaluateJudgment(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    const zone = space.position.zone as BattlefieldZone;
    await getBattlefield(card.player, zone).sharedLocationCard?.modifiers.add(
      makeJudgmentEffect(game, card, zone)
    );
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateJudgment(game, card, zone)))
  )
};
