import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import {
  EnhanceModifier,
  isEnhanced
} from '../../../../modifier/modifiers/enhance.modifier';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import {
  evaluateCardsGained,
  evaluateStun,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';

const CONFIG = {
  STUN: 1,
  CARDS_PER_STUNNED_ENEMY: 1,
  ENHANCE_COST: 4
};

const isTarget = (minion: MinionCard) => minion.isOnBattlefield;

const isStunned = (minion: MinionCard) => minion.modifiers.has(StunnedModifier);

const getStunnedEnemies = (card: AnyCard, zone: BattlefieldZone) =>
  getMinionsAt(card.player.opponent, zone).filter(isStunned);

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) => {
    const zone = target.battlefield?.zone;
    if (!zone) return 0;

    const stunnedCount =
      getStunnedEnemies(card, zone).length + (isStunned(target) ? 0 : 1);
    return (
      evaluateStun(game, card.player, target, CONFIG.STUN) +
      evaluateCardsGained(
        card.player,
        card.player,
        Math.min(
          stunnedCount * CONFIG.CARDS_PER_STUNNED_ENEMY,
          card.player.cardManager.remainingCardsInMainDeck,
          // the Reserve has no limit
          isEnhanced(card) ? Infinity : card.player.cardManager.getRoomInHand(card)
        )
      )
    );
  }
};

export const frigidCorona: SpellBlueprint<MinionCard> = {
  id: 'frigid-corona',
  name: 'Frigid Corona',
  description: dedent /*html*/ `
  <rt-keyword>Stun ${CONFIG.STUN}</rt-keyword> an enemy minion at a battlefield, then <rt-keyword>Draw</rt-keyword> a card for each <rt-keyword>Stunned</rt-keyword> enemy there.
  <rt-keyword>Enhance ${CONFIG.ENHANCE_COST}</rt-keyword>: <rt-keyword>Reserve</rt-keyword> them instead.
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
  canPlay: (game, card) => singleEnemyMinionTargetRules.canPlay(game, card, isTarget),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      predicate: isTarget,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isTarget
      ),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit(game, card) {
    await card.modifiers.add(
      new EnhanceModifier(game, card, { amount: CONFIG.ENHANCE_COST })
    );
  },
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    const zone = target?.battlefield?.zone;
    // it can leave the battlefield in response to the spell
    if (!target || !zone) return;

    await target.modifiers.add(new StunnedModifier(game, card, { amount: CONFIG.STUN }));

    const { cardManager } = card.player;
    const cards = getStunnedEnemies(card, zone).length * CONFIG.CARDS_PER_STUNNED_ENEMY;
    if (isEnhanced(card)) {
      await cardManager.drawIntoReserve(cards);
    } else {
      await cardManager.draw(cards);
    }
  },
  aiHints: targetedSpellPersona(targeting)
};
