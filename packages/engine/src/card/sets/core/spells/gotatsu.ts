import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { SpellDamage } from '../../../../utils/damage';
import { evaluateCardsGained, evaluateDamage } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 1,
  CARDS_DRAWN: 1
};

const getCardsDrawn = (card: AnyCard) =>
  Math.min(
    CONFIG.CARDS_DRAWN,
    card.player.cardManager.remainingCardsInMainDeck,
    card.player.cardManager.getRoomInHand(card)
  );

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, new SpellDamage(CONFIG.DAMAGE, card)) +
    evaluateCardsGained(card.player, card.player, getCardsDrawn(card))
};

export const gotatsu: SpellBlueprint<MinionCard> = {
  id: 'gotatsu',
  name: 'Gotatsu',
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to a minion. Draw a card.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/gotatsu'),
  sounds: {
    play: 'sfx_spell_phoenixfire'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_fireslash',
          animation: 'default',
          offset: { x: -7.5, y: 0 },
          rotation: -90
        },
        { type: 'light', color: '#ff003c', duration: 1040 }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));
    await card.player.cardManager.draw(CONFIG.CARDS_DRAWN);
  },
  aiHints: targetedSpellPersona(targeting)
};
