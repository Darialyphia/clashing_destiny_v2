import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  formatStatsBuff,
  singleEnemyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { Modifier } from '../../../../modifier/modifier.entity';
import { BurnModifier } from '../../../../modifier/modifiers/burn.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { AI_SCORE } from '../../../../ai/ai-score';
import { evaluateBurn, evaluateStatBuff } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  BUFF: { cmd: 1, atk: 0, hp: 0 }
};

/**
 * keeps the Burn it gives equal to the hand size of the minion's controller, on top of the Burn from other cards
 * unique with stacks: two of them on the same minion add up
 */
const makeBurden = (game: Game, card: AnyCard) => {
  let burnGiven = 0;

  return new Modifier<MinionCard>('burden-of-knowledge', game, card, {
    name: 'Burden of Knowledge',
    description: "This minion's Burn grows and shrinks with its owner's hand.",
    icon: 'icons/keyword-burn',
    isUnique: true,
    mixins: [
      // Burn goes down at the start of the turn: the stack lost is one of these only if no other card gave any,
      // and the handler below gives it back
      new GameEventModifierMixin<typeof GAME_EVENTS.TURN_START, MinionCard>(game, {
        eventName: GAME_EVENTS.TURN_START,
        // right after the Burn went down
        priority: Number.MAX_SAFE_INTEGER - 1,
        handler(_event, modifier) {
          const burn = modifier.target.modifiers.get(BurnModifier)?.stacks ?? 0;
          burnGiven = Math.min(burnGiven, burn);
        }
      }),
      // cards enter and leave the hand in many ways, some without any event of their own
      new GameEventModifierMixin<'*', MinionCard>(game, {
        eventName: '*',
        async handler(_event, modifier) {
          const minion = modifier.target;
          if (!minion.isOnBoard) return;

          const change =
            minion.player.cardManager.hand.length * modifier.stacks - burnGiven;
          if (change === 0) return;
          // set first: changing the Burn emits events too
          burnGiven += change;

          if (change > 0) {
            await minion.modifiers.add(new BurnModifier(game, card, { stacks: change }));
          } else {
            await minion.modifiers.get(BurnModifier)?.removeStacks(-change);
          }
        }
      }),
      new RemoveOnLeaveBoardModifierMixin(game)
    ]
  });
};

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleEnemyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) => {
    if (target.commandment <= 0) return AI_SCORE.PASS;
    // the hand is refilled every turn, then played: it costs about half a full hand to score
    const handSize = Math.max(
      target.player.cardManager.hand.length,
      game.config.CARDS_DRAWN_PER_TURN
    );
    return (
      evaluateBurn(card.player, target, Math.floor(handSize / 2)) +
      evaluateStatBuff(game, card.player, target, CONFIG.BUFF)
    );
  }
};

export const burdenOfKnowledge: SpellBlueprint<MinionCard> = {
  id: 'burden-of-knowledge',
  name: 'Burden of Knowledge',
  description: dedent /*html*/ `
  Give an enemy minion ${formatStatsBuff(CONFIG.BUFF)} and <rt-keyword>Burn X</rt-keyword>, where X is always the number of cards in its owner's hand.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/burden-of-knowledge'),
  sounds: {
    play: 'sfx_unit_run_magical_4'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_teleportrecallblue', animation: 'default' },
        {
          sprite: 'fx_impact',
          animation: 'impactbluemedium',
          offset: { x: 0, y: 10 },
          rotation: 90
        }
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

    await target.modifiers.add(
      new SimpleStatsBuffModifier('burden-of-knowledge-buff', game, card, {
        name: 'Burden of Knowledge',
        ...CONFIG.BUFF
      })
    );
    await target.modifiers.add(makeBurden(game, card));
  },
  aiHints: targetedSpellPersona(targeting)
};
