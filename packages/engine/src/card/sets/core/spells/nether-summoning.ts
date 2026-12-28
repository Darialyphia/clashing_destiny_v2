import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  cardsInAllyDiscardPile,
  defaultCardArt,
  isMinion,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import {
  evaluateDestroy,
  evaluateMinionStatsInHand,
  evaluateMinionSummoned
} from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  COST_INCREASE: 2
};

const getMaxCost = (sacrifice: MinionCard) => sacrifice.manaCost + CONFIG.COST_INCREASE;

const isSummonable =
  (maxCost: number, sacrifice: MinionCard) =>
  (candidate: AnyCard): candidate is MinionCard =>
    isMinion(candidate) && !candidate.equals(sacrifice) && candidate.manaCost <= maxCost;

const getSummonable = (sacrifice: MinionCard) =>
  [...sacrifice.player.cardManager.discardPile].filter(
    isSummonable(getMaxCost(sacrifice), sacrifice)
  );

const hasSummonable = (sacrifice: MinionCard) => getSummonable(sacrifice).length > 0;

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(game, card, hasSummonable),
  evaluate: (game, card, target) =>
    evaluateDestroy(game, card.player, target) +
    Math.max(
      ...getSummonable(target).map(minion =>
        evaluateMinionSummoned(card.player, card.player, minion)
      )
    )
};

const chooseSummoned = async (
  game: Game,
  card: AnyCard,
  maxCost: number,
  sacrifice: MinionCard
) => {
  const predicate = isSummonable(maxCost, sacrifice);
  const candidates = [...card.player.cardManager.discardPile].filter(predicate);
  if (candidates.length <= 1) return candidates[0];

  const result = await cardsInAllyDiscardPile.getTargets<MinionCard, false>(game, card, {
    player: card.player,
    predicate,
    label: `Choose a minion costing ${maxCost} or less to summon`,
    timeoutFallback: [candidates[0]],
    canCancel: false,
    aiHints: {
      shouldPick: (_game, _player, candidate) =>
        evaluateMinionStatsInHand(candidate as MinionCard)
    }
  });
  return result.cancelled ? undefined : result.result[card.player.id].cards[0];
};

export const netherSummoning: SpellBlueprint<MinionCard> = {
  id: 'nether-summoning',
  name: 'Nether Summoning',
  description: dedent /*html*/ `
  Destroy an ally minion, then summon another minion costing up to ${CONFIG.COST_INCREASE} more from your discard pile in its place.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/nether-summoning'),
  sounds: {
    play: 'sfx_spell_nethersummoning'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f4_soulshatterpact', animation: 'default' },
        { type: 'light', color: '#e100ff', duration: 1680 }
      ],
      applied: [
        {
          sprite: 'fx_teleportpurpleorb',
          animation: 'default',
          flipY: true,
          reverse: true
        },
        {
          sprite: 'fx_f4_nethersummoning',
          animation: 'default',
          offset: { x: 0, y: 35 }
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleAllyMinionTargetRules.canPlay(game, card, hasSummonable),
  getTargets: (game, card) =>
    singleAllyMinionTargetRules.getTargets({
      game,
      card,
      label: 'Select an ally minion to destroy',
      predicate: hasSummonable,
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        hasSummonable
      ),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [sacrifice] = targets.cards;
    const space = sacrifice?.position;
    if (!space) return;

    // read on the board: what changes its cost can end once it is destroyed
    const maxCost = getMaxCost(sacrifice);
    await sacrifice.destroy(card);

    // an effect triggered by its destruction can fill the space
    if (!space.isEmpty) return;
    const summoned = await chooseSummoned(game, card, maxCost, sacrifice);
    await summoned?.playImmediatelyAt(space, { shouldExhaust: false });
  },
  aiHints: targetedSpellPersona(targeting)
};
