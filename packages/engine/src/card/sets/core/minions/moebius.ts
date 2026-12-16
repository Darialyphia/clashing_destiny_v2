import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { Modifier } from '../../../../modifier/modifier.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { MinionCard } from '../../../entities/minion.entity';
import type { Game } from '../../../../game/game';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { FACTION_IDS } from '../../../factions/factions';

const SWAP_MODIFIER_ID = 'moebius-swap';

/**
 * Attack becomes current Health and Health becomes Attack, so damage doesn't carry over:
 * a 2/1/5 with 3 damage becomes a 2/2/1.
 * The swap is kept as Attack and Health deltas so that auras still apply on top of it.
 */
const swapAttackAndHealth = async (game: Game, card: MinionCard) => {
  const newAtk = card.remainingHp;
  const newHp = card.atk;

  // clear damage first: removing the previous swap must not kill the minion
  card.damageTracker.resetDamageTaken();
  await card.modifiers.remove(SWAP_MODIFIER_ID);

  const atkDelta = newAtk - card.atk;
  const hpDelta = newHp - card.maxHp;
  await card.modifiers.add(
    new Modifier<MinionCard>(SWAP_MODIFIER_ID, game, card, {
      name: 'Twisted',
      description: 'My Attack and Health were swapped.',
      mixins: [
        new MinionInterceptorModifierMixin(game, {
          key: 'atk',
          interceptor: value => Math.max(0, value + atkDelta)
        }),
        // a minion swapped with 0 Attack ends up with 0 Health and dies
        new MinionInterceptorModifierMixin(game, {
          key: 'maxHp',
          interceptor: value => value + hpDelta
        }),
        new RemoveOnLeaveBoardModifierMixin(game)
      ]
    })
  );
};

export const moebius: MinionBlueprint = {
  id: 'moebius',
  name: 'Moebius',
  description: dedent /*html*/ `
  <rt-timing>Start of turn</rt-timing>: Swap my Attack and Health.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/moebius'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_spell_entropicdecay',
    dealDamage: 'sfx_f3_dunecaster_impact',
    takeDamage: 'sfx_f3_dunecaster_hit',
    death: 'sfx_neutral_spelljammer_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('moebius-twist', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.TURN_START,
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Moebius swaps its Attack and Health.'
                })
              );
              await swapAttackAndHealth(game, card);
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    shouldScore: () => 1,
    getThreatScore: () => 1
  }
};
