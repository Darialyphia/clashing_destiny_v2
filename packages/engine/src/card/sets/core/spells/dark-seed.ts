import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { SpellDamage } from '../../../../utils/damage';
import { evaluateDamage } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';

const getDamage = (card: AnyCard) =>
  new SpellDamage(card.player.opponent.cardManager.hand.length, card);

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleEnemyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, getDamage(card))
};

export const darkSeed: SpellBlueprint<MinionCard> = {
  id: 'dark-seed',
  name: 'Dark Seed',
  description: dedent /*html*/ `
  Deal damage to an enemy minion equal to the number of cards in your opponent's hand.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/dark-seed'),
  sounds: {
    play: 'sfx_spell_darkseed'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) =>
    card.player.opponent.cardManager.hand.length > 0 &&
    singleEnemyMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.takeDamage(card, getDamage(card));
  },
  aiHints: targetedSpellPersona(targeting)
};
