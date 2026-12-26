import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateWallsAt, summonWall } from '../../../wall-utils';
import {
  evaluateMinionRecalled,
  evaluateMinionsLeaving
} from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { iceBarrier } from '../minions/ice-barrier';

const isTarget = (minion: MinionCard) => minion.isOnBattlefield;

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) => {
    const { battlefield, position } = target;
    if (!battlefield || !position) return 0;
    return (
      // like a recall: its owner has to pay for it again
      evaluateMinionRecalled(game, card.player, target) +
      evaluateMinionsLeaving(game, card.player, battlefield.zone, [target]) +
      evaluateWallsAt(game, card, [position], {
        wall: iceBarrier,
        affectsMinionInFront: true
      })
    );
  }
};

export const hailstonePrison: SpellBlueprint<MinionCard> = {
  id: 'hailstone-prison',
  name: 'Hailstone Prison',
  description: dedent /*html*/ `
  Put a minion at a battlefield into its owner's <rt-keyword>Reserve</rt-keyword>, then summon an <rt-card>Ice Barrier</rt-card> in its place.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/hailstone-prison'),
  sounds: {
    play: 'sfx_spell_icepillar'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 3,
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
  async onPlay(_game, card, targets) {
    const [target] = targets.cards;
    // it can leave the board in response to the spell
    if (!target?.isOnBattlefield) return;
    const space = target.position;
    if (!space) return;

    await target.addToReserve();
    await summonWall(card, iceBarrier, space);
  },
  aiHints: targetedSpellPersona(targeting)
};
