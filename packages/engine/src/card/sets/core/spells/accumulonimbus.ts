import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { summonDervish } from '../../../dervish-utils';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { LoyaltyModifier } from '../../../../modifier/modifiers/loyalty.modifier';
import type { Player } from '../../../../player/player.entity';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import { windDervish } from '../minions/wind-dervish';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  LOYALTY: 1
};

const getEmptySpaces = (card: AnyCard) =>
  card.player.boardSide.base.filter(space => space.isEmpty);

const summonInBase = async (card: AnyCard) => {
  const [space] = getEmptySpaces(card);
  if (!space) return;
  await summonDervish(card, space);
};

// two of them add up
const makeStorm = (game: Game, card: AnyCard) =>
  new Modifier<Player>('accumulonimbus', game, card, {
    name: 'Accumulonimbus',
    description: 'After you play a card this turn, summon a Wind Dervish in your base.',
    isUnique: false,
    mixins: [
      new GameEventModifierMixin(game, {
        eventName: GAME_EVENTS.CARD_AFTER_PLAY,
        // the storm is already there when the spell itself is done being played
        filter: event =>
          event.data.card.isAlly(card) &&
          !event.data.card.equals(card) &&
          getEmptySpaces(card).length > 0,
        async handler() {
          await game.emit(
            GAME_EVENTS.CARD_EFFECT_TRIGGERED,
            new CardEffectTriggeredEvent({
              card,
              message: 'Accumulonimbus summons a Wind Dervish.'
            })
          );
          await summonInBase(card);
        }
      }),
      new UntilEndOfTurnModifierMixin(game)
    ]
  });

/**
 * how many other cards of the hand the mana left can pay for, the cheapest ones first
 */
const countFollowUps = (card: AnyCard) => {
  const { hand } = card.player.cardManager;
  let manaLeft = card.player.mana - card.manaCost;
  return hand
    .filter(other => !other.equals(card))
    .map(other => other.manaCost)
    .sort((a, b) => a - b)
    .filter(cost => {
      if (cost > manaLeft) return false;
      manaLeft -= cost;
      return true;
    }).length;
};

export const accumulonimbus: SpellBlueprint = {
  id: 'accumulonimbus',
  name: 'Accumulonimbus',
  description: dedent /*html*/ `
  <rt-keyword>Loyalty ${CONFIG.LOYALTY}</rt-keyword>.
  Summon a <rt-card>Wind Dervish</rt-card> in your base. For the rest of the turn, after you play a card, summon another one.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/accumulonimbus'),
  sounds: {
    play: 'sfx_spell_entropicdecay'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f3_sandportal', animation: 'default', reverse: true },
        { sprite: 'fx_tornadoswirl', animation: 'default', tint: '#c8961e' },
        { type: 'light', color: '#ff9600', duration: 2800 },
        { sprite: 'fx_ringswirl', animation: 'default', flipY: true }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 3,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({
      game,
      card,
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    }),
  async onInit(game, card) {
    await card.modifiers.add(new LoyaltyModifier(game, card, { amount: CONFIG.LOYALTY }));
  },
  async onPlay(game, card) {
    await summonInBase(card);
    await card.player.modifiers.add(makeStorm(game, card));
  },
  aiHints: spellPersona((_game, card) => {
    const dervishes = Math.min(1 + countFollowUps(card), getEmptySpaces(card).length);
    return (
      dervishes *
      evaluateMinionSummoned(card.player, card.player, windDervish, {
        thisTurnOnly: true
      })
    );
  })
};
