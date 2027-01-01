import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import {
  evaluateCardsGained,
  evaluateExhaust,
  evaluateStun,
  isStunned
} from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';

const CONFIG = {
  CARDS_DRAWN: 1
};

const isTarget = (minion: MinionCard) => minion.isOnBattlefield;

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) => {
    const { player } = card;
    if (!isStunned(target)) return evaluateStun(game, player, target);

    const cardsDrawn = Math.min(
      CONFIG.CARDS_DRAWN,
      player.cardManager.remainingCardsInMainDeck,
      player.cardManager.getRoomInHand(card)
    );
    return (
      evaluateExhaust(game, player, target) +
      evaluateCardsGained(player, player, cardsDrawn)
    );
  }
};

export const frigidCorona: SpellBlueprint<MinionCard> = {
  id: 'frigid-corona',
  name: 'Frigid Corona',
  description: dedent /*html*/ `
  <rt-keyword>Stun</rt-keyword> a minion at a battlefield. If it is already <rt-keyword>Stunned</rt-keyword>, exhaust it instead and draw a card.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/frigid-corona'),
  sounds: {
    play: 'sfx_f6_icebeetle_death'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 2,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleMinionTargetRules.canPlay(game, card, isTarget),
  getTargets: (game, card) =>
    singleMinionTargetRules.getTargets({
      game,
      card,
      predicate: isTarget,
      timeoutFallback: singleMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isTarget
      ),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target?.isOnBoard) return;

    if (isStunned(target)) {
      await target.exhaust();
      await card.player.cardManager.draw(CONFIG.CARDS_DRAWN);
    } else {
      await target.modifiers.add(new StunnedModifier(game, card));
    }
  },
  aiHints: targetedSpellPersona(targeting)
};
