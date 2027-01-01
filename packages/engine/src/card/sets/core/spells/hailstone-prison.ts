import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import {
  evaluateMinionRecalled,
  evaluateMinionsLeaving
} from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const isRecallable = (card: AnyCard) => (minion: MinionCard) =>
  minion.isOnBattlefield && minion.owner.cardManager.getRoomInHand(card) > 0;

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleMinionTargetRules.getCandidates(game, card, isRecallable(card)),
  evaluate: (game, card, target) => {
    const { battlefield } = target;
    if (!battlefield) return 0;
    return (
      evaluateMinionRecalled(game, card.player, target) +
      evaluateMinionsLeaving(game, card.player, battlefield.zone, [target])
    );
  }
};

export const hailstonePrison: SpellBlueprint<MinionCard> = {
  id: 'hailstone-prison',
  name: 'Hailstone Prison',
  description: dedent /*html*/ `
  <rt-keyword>Recall</rt-keyword> a minion at a battlefield.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/hailstone-prison'),
  sounds: {
    play: 'sfx_spell_icepillar'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f6_hailstoneprison',
          animation: 'default',
          offset: { x: 0, y: 10 }
        },
        { type: 'light', color: '#3cffff', duration: 2480 }
      ]
    })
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
  canPlay: (game, card) =>
    singleMinionTargetRules.canPlay(game, card, isRecallable(card)),
  getTargets: (game, card) =>
    singleMinionTargetRules.getTargets({
      game,
      card,
      predicate: isRecallable(card),
      timeoutFallback: singleMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isRecallable(card)
      ),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(_game, _card, targets) {
    const [target] = targets.cards;
    // it can leave the board in response to the spell
    if (!target?.isOnBattlefield) return;
    await target.addToHand();
  },
  aiHints: targetedSpellPersona(targeting)
};
