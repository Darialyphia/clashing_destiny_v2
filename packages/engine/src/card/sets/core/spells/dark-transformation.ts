import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateDestroy, evaluateMinionSummoned } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { wraithling } from '../minions/wraithling';
import { spriteFx } from '../../../sprite-fx';

const isTarget = (minion: MinionCard) => minion.isOnBattlefield;

// in front of the enemy if possible, anywhere else on that side of the battlefield otherwise
const getSummonSpaces = (target: MinionCard) => {
  const { inFront, opponentZone } = target.position!;
  return inFront
    ? [inFront, ...opponentZone.filter(space => space !== inFront)]
    : opponentZone;
};

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) =>
    evaluateDestroy(game, card.player, target) +
    (getSummonSpaces(target).some(space => space.isEmpty)
      ? evaluateMinionSummoned(card.player, card.player, wraithling)
      : 0)
};

export const darkTransformation: SpellBlueprint<MinionCard> = {
  id: 'dark-transformation',
  name: 'Dark Transformation',
  description: dedent /*html*/ `
  Destroy an enemy minion at a battlefield, then summon a <rt-card>Wraithling</rt-card> exhausted on your side of that battlefield.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/dark-transformation'),
  sounds: {
    play: 'sfx_spell_darktransformation'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f4_darkfiretransformation',
          animation: 'default',
          offset: { x: 0, y: 20 }
        },
        { type: 'light', color: '#e100ff', duration: 2080 }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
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
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    // captured before the target leaves the board
    const spaces = getSummonSpaces(target);
    await target.destroy(card);

    const space = spaces.find(space => space.isEmpty);
    if (!space) return;

    const token = await card.player.generateCard<MinionCard>(
      wraithling.id,
      card.isFoil,
      card.foilEffectId
    );
    await token.playImmediatelyAt(space, { shouldExhaust: true });
  },
  aiHints: targetedSpellPersona(targeting)
};
