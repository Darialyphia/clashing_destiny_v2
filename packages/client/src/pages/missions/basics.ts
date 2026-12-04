import type { MinionCard } from '@game/engine/src/card/entities/minion.entity';
import type { TutorialMission } from '.';
import { makeTutorialDeck } from './utils';
import { SPEAKERS } from './speakers';
import { isDefined, waitFor } from '@game/shared';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import { GAME_EVENTS } from '@game/engine/src/game/game.events';
import type { TutorialContext } from '@game/engine/src/tutorial/v2/tutorial';
import { GAME_PHASES } from '@game/engine/src/game/game.enums';
import { match } from 'ts-pattern';
import {
  emptyBaseSpaceElement,
  getEmptyBaseSpaces,
  hasRunOutOfTurns,
  minionSpaceElement,
  startGoal,
  suggestedBattlefieldSpaceElement,
  validateMovingMinion
} from '../../tutorial/tutorial-utils';

// meta holds card ids, not cards: after a retry, cards of the previous game are stale
const firstMinion = (ctx: TutorialContext) =>
  ctx.game.cardSystem.getCardById<MinionCard>(ctx.meta.firstMinionId)!;
const secondMinion = (ctx: TutorialContext) =>
  ctx.game.cardSystem.getCardById<MinionCard>(ctx.meta.secondMinionId)!;

export const basicsTutorial: TutorialMission = {
  id: 'basics',
  name: 'Mission 1: Basics',
  // restore nextMission: 'resources' once the Resources mission is rewritten for hand-based mana
  options: {
    gameOptions: {
      players: [
        {
          id: 'p1',
          name: 'You',
          deck: {
            cards: makeTutorialDeck([
              ['tutorial-windblade-adept', 20],
              ['tutorial-silverguard-outpost', 1]
            ])
          }
        },
        {
          id: 'p2',
          name: 'Opponent',
          deck: {
            cards: makeTutorialDeck([
              ['bloodbound-invader', 20],
              ['tutorial-silverguard-outpost', 1]
            ])
          }
        }
      ],
      rngSeed: 'tutorial-seed',
      history: [],
      overrides: {
        config: {
          SHOULD_ROTATE_LOCATIONS: false,
          SHUFFLE_DECK_ON_GAME_START: false,
          CARDS_DRAWN_PER_TURN: 1,
          CARDS_MULLIGANED_PER_TURN: 0,
          INITIAL_HAND_SIZE: 0,
          START_OF_GAME_MULLIGANED_CARDS: 0,
          VICTORY_POINTS_TO_WIN: 2,
          SHOULD_PAY_MANA: false
        }
      }
    },
    boardType: 'single',
    meta: {},
    steps: [
      {
        id: 0,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup(ctx) {
          ctx.client.ui.displayedElements.reserveZone = false;
          ctx.client.ui.displayedElements.passButton = false;
          ctx.client.ui.displayedElements.victoryPoints = false;
          ctx.client.ui.displayedElements.initiativeIndicator = false;
          ctx.client.ui.displayedElements.battleLog = false;
          ctx.client.ui.displayedElements.mana = false;

          const { player1, player2 } = ctx.game.playerSystem;
          await ctx.script('summonMinion', {
            playerId: player1.id,
            blueprintId: 'tutorial-windblade-adept',
            spaceId: player1.boardSide.base[2].id,
            exhausted: false
          });
          await ctx.script('summonMinion', {
            playerId: player2.id,
            blueprintId: 'bloodbound-invader',
            spaceId: player2.boardSide.base[2].id,
            exhausted: false
          });
          // the player can move it to any space of the battlefield, so later steps find it by id rather than by position.
          // The first step starts outside of any input, so the scripts above have already run.
          ctx.meta.firstMinionId = player1.boardSide.base[2].card!.id;
        },
        teardown() {},
        solveCondition(ctx) {
          return firstMinion(ctx).isOnBattlefield;
        },
        validateInput(input, ctx) {
          return validateMovingMinion(
            firstMinion(ctx),
            input,
            ctx,
            CARD_LOCATIONS.LEFT_BATTLEFIELD
          );
        },
        textBoxes: [
          {
            text: 'The Bloodbound invaders are trying to take over our outpost!',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', right: '22%', bottom: '45%' },
            canManuallyAdvance: true
          },
          {
            text: 'Drag your minion to the battlefield to defend it!',
            speaker: SPEAKERS.lieutenant,
            // points at the minion, and follows it to the battlefield
            anchor: { type: 'card', card: firstMinion, placement: 'right' },
            canManuallyAdvance: false,
            advanceCondition() {
              return false;
            },
            gesture: {
              from: ctx => minionSpaceElement(ctx, firstMinion(ctx)),
              // the space facing the enemy's
              to: ctx =>
                suggestedBattlefieldSpaceElement(
                  ctx,
                  CARD_LOCATIONS.LEFT_BATTLEFIELD,
                  1
                )
            }
          }
        ]
      },
      {
        id: 1,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition(ctx) {
          return (
            ctx.game.playerSystem.player1.boardSide.leftBattlefield
              .commandmentScore === 2
          );
        },
        validateInput(input) {
          if (input.type !== 'score') {
            return {
              isValid: false,
              reason: 'You should score to strengthen your position'
            };
          }
          return {
            isValid: true
          };
        },
        textBoxes: [
          {
            text: 'Your opponent moved in too! <b>SCORE</b> to strengthen your position: drag your minion onto the outpost.',
            speaker: SPEAKERS.lieutenant,
            // on the left: the influence counters are on the right of the battlefield
            anchor: { type: 'card', card: firstMinion, placement: 'left' },
            canManuallyAdvance: false,
            advanceCondition() {
              return false;
            },
            // shows once the opponent has moved, which gives the initiative back
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(1500);
              await ctx.opponent.move(
                ctx.game.playerSystem.player2.boardSide.base[2].card!.id,
                CARD_LOCATIONS.LEFT_BATTLEFIELD,
                1
              );
            },
            gesture: {
              from: ctx => minionSpaceElement(ctx, firstMinion(ctx)),
              to: ctx =>
                ctx.client.ui.DOMSelectors.cardOnBoard(
                  ctx.game.playerSystem.player1.boardSide.leftBattlefield
                    .locationCard!.id
                ).element!
            }
          }
        ]
      },
      {
        id: 2,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition(ctx) {
          return ctx.game.turnSystem.initiativePlayer.equals(
            ctx.game.playerSystem.player2
          );
        },
        validateInput(input) {
          if (input.type !== 'pass') {
            return {
              isValid: false,
              reason: 'Pass to end the turn.'
            };
          }
          return {
            isValid: true
          };
        },
        textBoxes: [
          {
            text: 'Scoring gave you <b>INFLUENCE</b> on the battlefield...',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', right: '22%', bottom: '45%' },
            canManuallyAdvance: true,
            async onEnter(ctx) {
              await waitFor(500);
              ctx.client.ui.highlightedElement =
                ctx.client.ui.DOMSelectors.influence(
                  ctx.game.playerSystem.player1.id,
                  'left_battlefield'
                ).element!;
            }
          },
          {
            text: "...equal to your minion's influence. Scoring also <b>EXHAUSTS</b> the minion: it can't act again this turn.",
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', right: '22%', bottom: '45%' },
            canManuallyAdvance: true,
            onEnter(ctx) {
              ctx.client.ui.highlightedElement =
                ctx.client.ui.DOMSelectors.cardCommandment(
                  ctx.meta.firstMinionId
                ).element;
            }
          },
          {
            text: 'At the end of the turn, the player with the most influence gains a <b>VICTORY POINT</b>. Fill up your gauge to win!',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', left: '-5%', bottom: '25%' },
            canManuallyAdvance: true,
            async onEnter(ctx) {
              ctx.client.ui.displayedElements.victoryPoints = true;
              ctx.client.ui.displayedElements.passButton = true;
              ctx.client.ui.displayedElements.initiativeIndicator = true;

              await waitFor(100);
              ctx.client.ui.highlightedElement =
                ctx.client.ui.DOMSelectors.victoryPoints(
                  ctx.game.playerSystem.player1.id
                ).element!;
            }
          },
          {
            text: 'Your opponent scored too: you are tied. Players take turns, one action at a time: each action gives the <b>INITIATIVE</b> to the other player.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', right: '22%', bottom: '45%' },
            hideDuringOpponentInitiative: true,
            canManuallyAdvance: true,
            async onEnter(ctx) {
              ctx.client.ui.highlightedElement = null;
              await waitFor(1000);
              void ctx.opponent.score(
                ctx.game.playerSystem.player2.boardSide.leftBattlefield
                  .spaces[1].card!.id
              );
            }
          },
          {
            text: "You have nothing else to do, so let's <b>PASS</b>. When both players pass in a row, the turn ends.",
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', left: '0%', bottom: '35%' },
            canManuallyAdvance: false,
            advanceCondition() {
              return false;
            },
            async onEnter(ctx) {
              ctx.client.ui.highlightedElement =
                ctx.client.ui.DOMSelectors.passButton.element!;
            }
          }
        ]
      },
      {
        id: 3,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition(ctx) {
          return ctx.game.playerSystem.player1.minionsInBase.length > 0;
        },
        validateInput(input, ctx) {
          const gamePhaseState = ctx.game.gamePhaseSystem.getState();
          if (gamePhaseState === 'main_phase') {
            if (input.type !== 'declarePlayCard') {
              return {
                isValid: false,
                reason: 'Play the Windblade Adept in your hand.'
              };
            }
          } else {
            const isEmptyBaseSpace =
              input.type === 'selectSpaceOnBoard' &&
              getEmptyBaseSpaces(ctx).some(
                space => space.id === input.payload.id
              );
            if (
              !isEmptyBaseSpace &&
              input.type !== 'cancelInteraction' &&
              input.type !== 'cancelPlayingCard'
            ) {
              return {
                isValid: false,
                reason: 'Drag your minion onto your base.'
              };
            }
          }
          return {
            isValid: true
          };
        },
        textBoxes: [
          {
            text: 'Your opponent passed too, so the turn is over. You were tied, so no one gained a Victory Point. Influence resets every turn.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', right: '22%', bottom: '45%' },
            canManuallyAdvance: true,
            onEnter(ctx) {
              ctx.client.ui.highlightedElement =
                ctx.client.ui.DOMSelectors.cardOnBoard(
                  ctx.game.playerSystem.player1.boardSide.leftBattlefield
                    .locationCard!.id
                ).element!;
              void ctx.opponent.pass();
            }
          },
          {
            text: 'You drew a new minion! Drag it onto your <b>Base</b> to play it: minions always enter play there.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', right: '22%', bottom: '45%' },
            canManuallyAdvance: false,
            advanceCondition() {
              return false;
            },
            async onEnter(ctx) {
              ctx.client.ui.highlightedElement = null;
              await ctx.opponent.pass();
            },
            gesture: {
              from(ctx) {
                const cardInHand =
                  ctx.game.playerSystem.player1.cardManager.hand[0];
                if (!cardInHand) return null;
                return ctx.client.ui.DOMSelectors.cardInHand(
                  cardInHand.id,
                  ctx.game.playerSystem.player1.id
                ).element!;
              },
              to: emptyBaseSpaceElement
            }
          }
        ]
      },
      {
        id: 4,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup(ctx) {
          ctx.meta.secondMinionId =
            ctx.game.playerSystem.player1.minionsInBase[0].id;
        },
        teardown() {},
        solveCondition(ctx) {
          return secondMinion(ctx).isOnBattlefield;
        },
        validateInput(input, ctx) {
          return validateMovingMinion(
            secondMinion(ctx),
            input,
            ctx,
            CARD_LOCATIONS.LEFT_BATTLEFIELD
          );
        },
        textBoxes: [
          {
            text: 'Your opponent played a minion of their own. Move yours to the battlefield to prepare for the assault.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', right: '22%', bottom: '45%' },
            canManuallyAdvance: false,
            advanceCondition() {
              return false;
            },
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              const { player2 } = ctx.game.playerSystem;
              await waitFor(500);
              // not awaited: playing the card waits for its space to be selected
              void ctx.opponent.playCard(player2.cardManager.hand[0].id);
              await waitFor(500);
              void ctx.opponent.selectSpace(player2.boardSide.base[2].id);
            },
            gesture: {
              from: ctx => minionSpaceElement(ctx, secondMinion(ctx)),
              to: ctx =>
                suggestedBattlefieldSpaceElement(
                  ctx,
                  CARD_LOCATIONS.LEFT_BATTLEFIELD
                )
            }
          }
        ]
      },
      {
        id: 5,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition(ctx) {
          return firstMinion(ctx).isExhausted;
        },
        validateInput(input, ctx) {
          if (input.type !== 'declareAttack') {
            return {
              isValid: false,
              reason: 'Attack the enemy Bloodbound Invader.'
            };
          }
          if (input.payload.attackerId !== ctx.meta.firstMinionId) {
            return {
              isValid: false,
              reason: 'Attack with the minion the pointer starts from.'
            };
          }
          return {
            isValid: true
          };
        },
        textBoxes: [
          {
            text: 'Your opponent scored again, so its minion is now exhausted. Drag your first minion onto it to <b>ATTACK</b>!',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', right: '22%', bottom: '45%' },
            canManuallyAdvance: false,
            advanceCondition() {
              return false;
            },
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              await waitFor(1000);
              void ctx.opponent.score(
                ctx.game.playerSystem.player2.boardSide.leftBattlefield
                  .spaces[1].card!.id
              );
            },
            gesture: {
              from: ctx => minionSpaceElement(ctx, firstMinion(ctx)),
              to: ctx =>
                ctx.client.ui.DOMSelectors.boardSpace('p2-left_battlefield-1')
                  .element!
            }
          }
        ]
      },
      {
        id: 6,
        canRetry: () => false,
        failedCondition: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition(ctx) {
          return !isDefined(
            ctx.game.playerSystem.player2.boardSide.leftBattlefield.spaces[1]
              .card
          );
        },
        validateInput(input, ctx) {
          if (input.type !== 'declareAttack') {
            return {
              isValid: false,
              reason: 'Attack the enemy Bloodbound Invader.'
            };
          }
          if (input.payload.attackerId !== ctx.meta.secondMinionId) {
            return {
              isValid: false,
              reason: 'Attack with the minion the pointer starts from.'
            };
          }
          return {
            isValid: true
          };
        },
        textBoxes: [
          {
            text: "Attacking deals damage equal to your minion's <b>ATTACK</b>...",
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', right: '22%', bottom: '45%' },
            canManuallyAdvance: true,
            async onEnter(ctx) {
              await waitFor(2000);
              ctx.client.ui.highlightedElement =
                ctx.client.ui.DOMSelectors.cardAttack(
                  ctx.meta.firstMinionId
                ).element;
            }
          },
          {
            text: '...and a minion is destroyed once its damage reaches its <b>HEALTH</b>.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', right: '22%', bottom: '45%' },
            canManuallyAdvance: true,
            onEnter(ctx) {
              ctx.client.ui.highlightedElement =
                ctx.client.ui.DOMSelectors.cardHp(
                  ctx.meta.firstMinionId
                ).element;
            }
          },
          {
            text: "Attacking exhausts a minion, but moving doesn't. Your opponent sent another minion: attack it with your other one!",
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', right: '22%', bottom: '45%' },
            canManuallyAdvance: false,
            advanceCondition() {
              return false;
            },
            // shows once the opponent has moved, which gives the initiative back
            hideDuringOpponentInitiative: true,
            async onEnter(ctx) {
              ctx.client.ui.highlightedElement = null;
              await waitFor(500);
              await ctx.opponent.move(
                ctx.game.playerSystem.player2.boardSide.base[2].card!.id,
                CARD_LOCATIONS.LEFT_BATTLEFIELD,
                1
              );
            },
            gesture: {
              from: ctx => minionSpaceElement(ctx, secondMinion(ctx)),
              to: ctx =>
                ctx.client.ui.DOMSelectors.boardSpace('p2-left_battlefield-1')
                  .element!
            }
          }
        ]
      },
      {
        id: 7,
        canRetry: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition(ctx) {
          return (
            ctx.game.playerSystem.player1.boardSide.leftBattlefield
              .commandmentScore === 3
          );
        },
        failedCondition: ctx => {
          const minions = ctx.game.playerSystem.player1.minions;
          if (minions.length < 3) return false;

          return (
            minions.every(m => m.isExhausted) &&
            ctx.game.playerSystem.player1.boardSide.leftBattlefield
              .commandmentScore !== 3
          );
        },
        validateInput(input) {
          if (input.type === 'pass') {
            return {
              isValid: false,
              reason:
                'Try to score with your Silverguard Knight before passing.'
            };
          }
          return {
            isValid: true
          };
        },
        textBoxes: [
          {
            text: 'Ouch, your minion took damage this time! The enemy was <b>READY</b> (not exhausted), so it struck back. Keep that in mind!',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', right: '22%', bottom: '45%' },
            canManuallyAdvance: true,
            async onEnter(ctx) {
              await waitFor(2000);
              ctx.client.ui.highlightedElement =
                ctx.client.ui.DOMSelectors.cardHp(
                  ctx.meta.secondMinionId
                ).element;
            }
          },
          {
            text: 'Your opponent is still ahead in influence, but here comes a <b>Silverguard Knight</b> with 3 influence! Play it, move it to the battlefield and score with it.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', right: '22%', bottom: '45%' },
            canManuallyAdvance: false,
            advanceCondition() {
              return false;
            },
            async onEnter(ctx) {
              ctx.client.ui.highlightedElement = null;
              await ctx.script('addCardToHand', {
                playerId: ctx.game.playerSystem.player1.id,
                blueprintId: 'tutorial-silverguard-knight'
              });
              await ctx.opponent.pass();

              const unsub = ctx.game.on(
                GAME_EVENTS.TURN_INITATIVE_CHANGE,
                async event => {
                  if (
                    event.data.newInitiativePlayer ===
                    ctx.game.playerSystem.player2
                  ) {
                    await waitFor(300);
                    void ctx.opponent.pass();
                  }
                }
              );
              ctx.game.once(GAME_EVENTS.TURN_START, unsub);
            }
          }
        ]
      },
      {
        id: 8,
        canRetry: () => false,
        meta: {},
        async setup() {},
        teardown() {},
        solveCondition(ctx) {
          return (
            ctx.game.turnSystem.elapsedTurns === 2 &&
            ctx.game.gamePhaseSystem.getState() === GAME_PHASES.MAIN
          );
        },
        failedCondition() {
          return false;
        },
        validateInput(input) {
          if (input.type !== 'pass') {
            return {
              isValid: false,
              reason: 'Pass to end the turn.'
            };
          }
          return {
            isValid: true
          };
        },
        textBoxes: [
          {
            text: 'Good job, you have more influence! <b>PASS</b> to end the turn and gain a Victory Point.',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', left: '0%', bottom: '35%' },
            canManuallyAdvance: false,
            advanceCondition() {
              return false;
            },
            onEnter(ctx) {
              ctx.client.ui.highlightedElement =
                ctx.client.ui.DOMSelectors.passButton.element!;
            }
          }
        ]
      },
      {
        id: 9,
        canRetry: () => false,
        meta: {},
        async setup(ctx) {
          startGoal(ctx);
          ctx.objective.show('Get <b>1 more Victory Point</b> to win');
        },
        teardown(ctx) {
          ctx.meta.stopOpponentAI?.();
        },
        solveCondition() {
          return false;
        },
        failedCondition: ctx => hasRunOutOfTurns(ctx),
        validateInput() {
          return {
            isValid: true
          };
        },
        textBoxes: [
          {
            text: 'One more Victory Point and you win! But the enemy called for reinforcements...',
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', left: '0%', bottom: '35%' },
            canManuallyAdvance: true,
            async onEnter(ctx) {
              ctx.client.ui.highlightedElement =
                ctx.client.ui.DOMSelectors.victoryPoints(
                  ctx.game.playerSystem.player1.id
                ).element!;
              const p1 = ctx.game.playerSystem.player1;
              // setup opponent hand
              const p2 = ctx.game.playerSystem.player2;

              await ctx.script('summonMinion', {
                playerId: p2.id,
                blueprintId: 'bloodbound-executor',
                spaceId: p2.boardSide.base[0].id,
                exhausted: false
              });
              await ctx.script('summonMinion', {
                playerId: p2.id,
                blueprintId: 'bloodbound-shaman',
                spaceId: p2.boardSide.base[1].id,
                exhausted: false
              });

              // setup player hand
              await ctx.script('addCardToHand', {
                playerId: p1.id,
                blueprintId: 'tutorial-silverguard-knight'
              });

              // stopped by the teardown: a retry would otherwise leave it acting on top of the new one
              ctx.meta.stopOpponentAI = ctx.client.onUpdateCompleted(
                async () => {
                  const shouldPlay = ctx.game.activePlayers
                    .map(p => p.id)
                    .includes(p2.id);
                  if (!shouldPlay) {
                    return;
                  }
                  await waitFor(500);
                  match(ctx.game.interaction.getContext())
                    // AI is playing a card, just pick whatever empty base slot available
                    .with({ state: 'select_space_on_board' }, async () => {
                      await waitFor(1000);
                      const emptySpace = p2.boardSide.base.find(
                        space => space.isEmpty
                      )!;
                      return ctx.opponent.selectSpace(emptySpace.id);
                    })
                    .with({ state: 'idle' }, () => {
                      // first play all cards in hand. This gives the player clear information of what they are facing
                      if (p2.cardManager.hand.length > 0) {
                        const card = p2.cardManager.hand[0];
                        return ctx.opponent.playCard(card.id);
                      }
                      // then move all minions to the battlefield
                      const [minionInBase] = p2.boardSide.base
                        .map(space => space.card)
                        .filter(isDefined);
                      if (minionInBase) {
                        const emptySpace =
                          p2.boardSide.leftBattlefield.spaces.find(
                            space => space.isEmpty
                          );
                        if (emptySpace) {
                          console.log('AI dispatch move', minionInBase.id);
                          return ctx.opponent.move(
                            minionInBase.id,
                            emptySpace.position.zone,
                            emptySpace.index
                          );
                        }
                      }
                      const availableMinionsInBatlefield =
                        p2.boardSide.leftBattlefield.spaces
                          .map(space => space.card)
                          .filter(isDefined)
                          .filter(minion => !minion.isExhausted);

                      const executor = availableMinionsInBatlefield.find(
                        minion => minion.blueprintId === 'bloodbound-executor'
                      ) as MinionCard;
                      if (executor) {
                        /*
                      executor always attacks:
                      - prioritizing a minion it can kill
                      - exhausted minions
                      */
                        const availableTargets =
                          p1.boardSide.leftBattlefield.spaces
                            .map(space => space.card)
                            .filter(isDefined) as MinionCard[];
                        const attackTarget = availableTargets.sort((a, b) => {
                          const canKillA = a.remainingHp <= executor.atk;
                          const canKillB = b.remainingHp <= executor.atk;
                          if (canKillA && !canKillB) return -1;
                          if (!canKillA && canKillB) return 1;
                          if (a.isExhausted && !b.isExhausted) return -1;
                          if (!a.isExhausted && b.isExhausted) return 1;
                          return 0;
                        })[0];
                        if (attackTarget) {
                          return ctx.opponent.attack(
                            executor.id,
                            attackTarget.id
                          );
                        }
                      }
                      const shaman = availableMinionsInBatlefield.find(
                        minion => minion.blueprintId === 'bloodbound-shaman'
                      ) as MinionCard;
                      if (shaman) {
                        // shaman always scores
                        return ctx.opponent.score(shaman.id);
                      }
                      const invader = availableMinionsInBatlefield.find(
                        minion => minion.blueprintId === 'bloodbound-invader'
                      ) as MinionCard;
                      if (invader) {
                        console.log('AI found invader', invader.id);
                        // invader always scores if AI has lower influence, otherwise attacks with same rules as executor
                        const isLosing = p2.boardSide.leftBattlefield.isLosing;
                        if (isLosing) {
                          return ctx.opponent.score(invader.id);
                        } else {
                          const availableTargets =
                            p1.boardSide.leftBattlefield.spaces
                              .map(space => space.card)
                              .filter(isDefined) as MinionCard[];
                          const attackTarget = availableTargets.sort((a, b) => {
                            const canKillA = a.remainingHp <= invader.atk;
                            const canKillB = b.remainingHp <= invader.atk;
                            if (canKillA && !canKillB) return -1;
                            if (!canKillA && canKillB) return 1;
                            if (a.isExhausted && !b.isExhausted) return -1;
                            if (!a.isExhausted && b.isExhausted) return 1;
                            return 0;
                          })[0];
                          if (attackTarget) {
                            return ctx.opponent.attack(
                              invader.id,
                              attackTarget.id
                            );
                          }
                        }
                      }
                      console.log('AI dispatch pass');
                      return ctx.opponent.pass();
                    })
                    .otherwise(() => {
                      void ctx.opponent.pass();
                    });
                }
              );
            }
          },
          {
            // shown right away after a retry, so it holds the hint
            text: "You're on your own now! Have more influence than the enemy when the turn ends. Choose wisely which minions attack and which score.",
            speaker: SPEAKERS.lieutenant,
            anchor: { type: 'screen', right: '22%', bottom: '45%' },
            canManuallyAdvance: false,
            advanceCondition() {
              return false;
            },
            onEnter(ctx) {
              ctx.client.ui.highlightedElement = null;
            }
          }
        ]
      }
    ]
  }
};
