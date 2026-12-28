import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt, isMinion } from '../../../card-utils';
import {
  CARD_KINDS,
  CARD_LOCATIONS,
  CARD_SETS,
  CARD_SPEED,
  RARITIES
} from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { SimpleManacostModifier } from '../../../../modifier/modifiers/simple-manacost-modifier';
import { Modifier } from '../../../../modifier/modifier.entity';
import type { Player } from '../../../../player/player.entity';
import { AbilityDamage } from '../../../../utils/damage';
import { AI_SCORE, stats } from '../../../../ai/ai-score';
import { evaluateManaGained } from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DISCOUNT: 2,
  DAMAGE: 2
};

/**
 * the mana saved on a minion of the hand, for the health it loses
 * nothing if it could not be played right after, or would not survive it
 */
const evaluateDiscountOn = (card: AnyCard, minion: MinionCard) => {
  const { player } = card;
  const discount = Math.min(CONFIG.DISCOUNT, minion.manaCost);
  const manaLeft = player.manaManager.mana - card.manaCost;
  if (minion.manaCost - discount > manaLeft) return AI_SCORE.PASS;
  if (minion.maxHp <= CONFIG.DAMAGE) return AI_SCORE.PASS;
  return evaluateManaGained(player, player, discount) - stats(CONFIG.DAMAGE);
};

// two of them both apply to the same minion
const makeNextMinionEffect = (game: Game, card: AnyCard) =>
  new Modifier<Player>('flash-reincarnation', game, card, {
    name: 'Flash Reincarnation',
    description: `Your next minion this turn costs ${CONFIG.DISCOUNT} less and takes ${CONFIG.DAMAGE} damage when played.`,
    isUnique: false,
    mixins: [
      new CardAuraModifierMixin(game, card, {
        isElligible: candidate =>
          isMinion(candidate) &&
          candidate.isAlly(card) &&
          candidate.location === CARD_LOCATIONS.HAND,
        getModifiers: () => [
          new SimpleManacostModifier('flash-reincarnation-discount', game, card, {
            amount: -CONFIG.DISCOUNT
          })
        ]
      }),
      new GameEventModifierMixin(game, {
        eventName: GAME_EVENTS.CARD_AFTER_PLAY,
        filter: event => isMinion(event.data.card) && event.data.card.isAlly(card),
        async handler(event, modifier) {
          const minion = event.data.card as MinionCard;
          await modifier.remove();
          if (!minion.isOnBoard) return;
          await minion.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
        }
      }),
      new UntilEndOfTurnModifierMixin(game)
    ]
  });

export const flashReincarnation: SpellBlueprint = {
  id: 'flash-reincarnation',
  name: 'Flash Reincarnation',
  description: dedent /*html*/ `
  The next minion you play this turn costs ${CONFIG.DISCOUNT} less and takes ${CONFIG.DAMAGE} damage.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/flash-reincarnation'),
  sounds: {
    play: 'sfx_spell_flashreincarnation'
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
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 0,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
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
  async onInit() {},
  async onPlay(game, card) {
    await card.player.modifiers.add(makeNextMinionEffect(game, card));
  },
  aiHints: spellPersona((_game, card) =>
    Math.max(
      AI_SCORE.PASS,
      ...card.player.cardManager.hand
        .filter(isMinion)
        .map(minion => evaluateDiscountOn(card, minion))
    )
  )
};
