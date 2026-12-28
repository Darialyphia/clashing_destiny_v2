import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { HatchModifier } from '../../../../modifier/modifiers/hatch.modifier';
import {
  evaluateMinionSummoned,
  evaluateMinionThreatOnBoard,
  fromPerspectiveOf
} from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { getHatchling, layEgg } from '../../../egg-utils';
import { egg } from '../minions/egg';
import { spriteFx } from '../../../sprite-fx';

// an Egg with nothing to hatch into can be neither hatched nor turned into an Egg
const isTarget = (minion: MinionCard) =>
  minion.blueprintId !== egg.id || !!getHatchling(minion);

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) => {
    const { player } = card;
    const owner = target.player;
    const hatchling = getHatchling(target);
    const hatchedNextTurn = evaluateMinionSummoned(
      owner,
      player,
      hatchling ?? target.blueprint,
      { exhausted: true }
    );

    return hatchling
      ? evaluateMinionSummoned(owner, player, hatchling) - hatchedNextTurn
      : // it is not destroyed: its On Destroyed effects do not count
        fromPerspectiveOf(
          owner.opponent,
          player,
          evaluateMinionThreatOnBoard(game, target)
        ) + hatchedNextTurn;
  }
};

export const eggMorph: SpellBlueprint<MinionCard> = {
  id: 'egg-morph',
  name: 'Egg Morph',
  description: dedent /*html*/ `
  Transform a minion into an <rt-card>Egg</rt-card> of itself. If it was already an <rt-card>Egg</rt-card>, hatch it instead.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/eggmorph'),
  sounds: {
    play: 'sfx_spell_boneswarm'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f5_earthsphere', animation: 'default', offset: { x: 0, y: -17.5 } },
        { type: 'light', color: '#00ff7f', duration: 2480 },
        { sprite: 'fx_heal', animation: 'default', offset: { x: -5, y: 20 } },
        {
          sprite: 'fx_heal',
          animation: 'default',
          offset: { x: 5, y: 12.5 },
          flipX: true
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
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
  async onPlay(game, _card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    const hatch = target.modifiers.get(HatchModifier);
    if (hatch) {
      await hatch.hatch();
      return;
    }

    const space = target.position;
    if (!space) return;
    // removing from the current location and not putting it anywhere basically removes it from the game
    await target.removeFromCurrentLocation();
    // the Egg belongs to whoever controlled the minion
    await layEgg(game, target, target.blueprint, { space });
  },
  aiHints: targetedSpellPersona(targeting)
};
