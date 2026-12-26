import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { transformMinion } from '../../../transform-utils';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import { evaluateCardsGained, evaluateTransform } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { ravager } from '../minions/ravager';

const CONFIG = {
  CARDS_RESERVED: 1
};

const isStunned = (minion: MinionCard) => minion.modifiers.has(StunnedModifier);

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) => {
    const { player } = card;
    const cardsReserved = isStunned(target)
      ? Math.min(CONFIG.CARDS_RESERVED, player.cardManager.remainingCardsInMainDeck)
      : 0;
    return (
      evaluateTransform(game, player, target, ravager) +
      evaluateCardsGained(player, player, cardsReserved)
    );
  }
};

export const aspectOfTheFox: SpellBlueprint<MinionCard> = {
  id: 'aspect-of-the-fox',
  name: 'Aspect of the Fox',
  description: dedent /*html*/ `
  Transform a minion into a <rt-card>Ravager</rt-card>. If it was <rt-keyword>Stunned</rt-keyword>, <rt-keyword>Reserve</rt-keyword> a card.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/aspect-of-the-fox'),
  sounds: {
    play: 'sfx_f6_ghostwolf_attack_swing'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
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
    // it can leave the board in response to the spell
    if (!target?.isOnBoard) return;

    // the stun goes away with the minion
    const wasStunned = isStunned(target);
    await transformMinion(card, target, ravager);
    if (wasStunned) {
      await card.player.cardManager.drawIntoReserve(CONFIG.CARDS_RESERVED);
    }
  },
  aiHints: targetedSpellPersona(targeting)
};
