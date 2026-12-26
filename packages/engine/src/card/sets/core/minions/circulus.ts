import dedent from 'dedent';
import { stats } from '../../../../ai/ai-score';
import { evaluateRecurringEffect } from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import type { BoardSpace } from '../../../../board/board-space.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { evaluateWallsAt, summonWall } from '../../../wall-utils';
import { iceBarrier } from './ice-barrier';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, emptyBoardSpaceTargetRules, isSpell } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

// what a spell played while it is at a battlefield brings
const BARRIER_VALUE = stats(1);

export const circulus: MinionBlueprint = {
  id: 'circulus',
  name: 'Circulus',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> <rt-timing>Once per turn</rt-timing> When you play a spell, you may summon an <rt-card>Ice Barrier</rt-card> in an empty space here, on either side.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/circulus'),
  sounds: {
    play: 'sfx_unit_deploy_2',
    attack: 'sfx_neutral_komodocharger_attack_swing',
    dealDamage: 'sfx_neutral_komodocharger_attack_impact',
    takeDamage: 'sfx_neutral_komodocharger_hit',
    death: 'sfx_neutral_komodocharger_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    const isHere = (space: BoardSpace) => space.position.zone === card.location;

    // only counts towards "once per turn" when the player summons the Ice Barrier
    let lastUsedAtTurn: number | null = null;
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('circulus', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_PLAY,
            filter: event =>
              isSpell(event.data.card) &&
              event.data.card.isAlly(card) &&
              lastUsedAtTurn !== game.turnSystem.elapsedTurns &&
              emptyBoardSpaceTargetRules.canPlay(game, isHere),
            async handler() {
              const result = await emptyBoardSpaceTargetRules.getTargets({
                game,
                card,
                label:
                  'You may select a space for an Ice Barrier. On an enemy space, it belongs to your opponent.',
                predicate: isHere,
                canCancel: true,
                timeoutFallback: [],
                aiHints: {
                  shouldPick: space =>
                    evaluateWallsAt(game, card, [space], {
                      wall: iceBarrier,
                      affectsMinionInFront: true
                    })
                }
              });
              if (result.cancelled) return;
              const [space] = result.result.spaces;
              if (!space) return;

              lastUsedAtTurn = game.turnSystem.elapsedTurns;
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Circulus summons an Ice Barrier.'
                })
              );
              await summonWall(card, iceBarrier, space);
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    getAbilityThreat: (game, card, base) =>
      card.isOnBattlefield ? base + evaluateRecurringEffect(game, BARRIER_VALUE) : base
  })
};
