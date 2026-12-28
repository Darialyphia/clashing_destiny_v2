import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  anywhereTargetRules,
  defaultCardArt,
  formatStatsBuff
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { evaluateCardsGained, evaluateStatBuff } from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  BUFF: { cmd: 0, atk: 1, hp: 0 },
  CARDS_RESERVED: 1
};

const getCardsToReserve = (card: AnyCard) =>
  Math.min(CONFIG.CARDS_RESERVED, card.player.cardManager.remainingCardsInMainDeck);

export const razorskin: SpellBlueprint = {
  id: 'razorskin',
  name: 'Razorskin',
  description: dedent /*html*/ `
  Give all ally minions ${formatStatsBuff(CONFIG.BUFF)}. <rt-keyword>Reserve</rt-keyword> a card.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/razorskin'),
  sounds: {
    play: 'sfx_spell_flashreincarnation'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_roots', animation: 'default', offset: { x: 0, y: -15 } },
        {
          sprite: 'fx_lightninghitgreen',
          animation: 'default',
          offset: { x: 0, y: 15 },
          reverse: true
        }
      ],
      applyTo: (_game, card) => card.player.minions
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
  canPlay: (_game, card) => card.player.minions.length > 0 || getCardsToReserve(card) > 0,
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({
      game,
      card,
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    }),
  async onInit() {},
  async onPlay(game, card) {
    for (const ally of card.player.minions) {
      await ally.modifiers.add(
        new SimpleStatsBuffModifier('razorskin', game, card, {
          ...CONFIG.BUFF,
          name: 'Razorskin',
          mixins: [new RemoveOnLeaveBoardModifierMixin(game)]
        })
      );
    }
    await card.player.cardManager.drawIntoReserve(CONFIG.CARDS_RESERVED);
  },
  aiHints: spellPersona((game, card) =>
    card.player.minions.reduce(
      (total, ally) => total + evaluateStatBuff(game, card.player, ally, CONFIG.BUFF),
      evaluateCardsGained(card.player, card.player, getCardsToReserve(card))
    )
  )
};
