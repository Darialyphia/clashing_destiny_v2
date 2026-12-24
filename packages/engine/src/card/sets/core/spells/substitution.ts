import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  minionTargetRules,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { AI_SCORE } from '../../../../ai/ai-score';
import { evaluateExhaust, evaluateReady } from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';

const isReady = (minion: MinionCard) => !minion.isExhausted;
const isExhausted = (minion: MinionCard) => minion.isExhausted;

const getReadyAllies = (game: Game, card: AnyCard) =>
  singleAllyMinionTargetRules.getCandidates(game, card, isReady);
const getExhaustedAllies = (game: Game, card: AnyCard) =>
  singleAllyMinionTargetRules.getCandidates(game, card, isExhausted);

const evaluateBestReady = (game: Game, card: AnyCard) =>
  Math.max(
    ...getExhaustedAllies(game, card).map(ally => evaluateReady(game, card.player, ally))
  );

const evaluateBestExhaust = (game: Game, card: AnyCard) =>
  Math.max(
    ...getReadyAllies(game, card).map(ally => evaluateExhaust(game, card.player, ally))
  );

const canPlay = (game: Game, card: AnyCard) =>
  getReadyAllies(game, card).length > 0 && getExhaustedAllies(game, card).length > 0;

export const substitution: SpellBlueprint<MinionCard> = {
  id: 'substitution',
  name: 'Substitution',
  description: dedent /*html*/ `
  Exhaust a ready ally minion to ready another ally minion.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/substitution'),
  sounds: {
    play: 'sfx_neutral_crossbones_attack_swing'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 2,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay,
  // the ready minion first, then the exhausted one
  getTargets: (game, card) =>
    minionTargetRules.getTargets({
      game,
      card,
      min: 2,
      max: 2,
      allowRepeat: false,
      label: 'Select a ready ally minion to exhaust, then an exhausted one to ready',
      timeoutFallback: [getReadyAllies(game, card)[0], getExhaustedAllies(game, card)[0]],
      canCancel: true,
      predicate: (minion, selected) =>
        minion.player.equals(card.player) &&
        (selected.length === 0 ? isReady(minion) : isExhausted(minion)),
      aiHints: {
        shouldPick: (candidate, _game, _player, ctx) => {
          const minion = candidate as MinionCard;
          return ctx.selectedCards.length === 0
            ? evaluateExhaust(game, card.player, minion) + evaluateBestReady(game, card)
            : evaluateReady(game, card.player, minion);
        }
      }
    }),
  async onInit() {},
  async onPlay(_game, _card, targets) {
    const [toExhaust, toReady] = targets.cards;
    if (!toExhaust || !toReady) return;

    await toExhaust.exhaust();
    await toReady.wakeUp();
  },
  aiHints: spellPersona((game, card) =>
    canPlay(game, card)
      ? evaluateBestExhaust(game, card) + evaluateBestReady(game, card)
      : AI_SCORE.PASS
  )
};
