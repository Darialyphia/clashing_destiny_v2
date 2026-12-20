import dedent from 'dedent';
import type { ArtifactBlueprint } from '../../../card-blueprint';
import {
  cardsInAllyDiscardPile,
  defaultCardArt,
  isMinion,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { ArtifactCard } from '../../../entities/artifact.entity';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { abilityArtifactPersona } from '../../../../ai/artifact-personas';
import { targetedAbilityHints } from '../../../../ai/ability-hints';
import { pickTarget, type CardTargeting } from '../../../../ai/targeting';
import {
  evaluateCardsGained,
  evaluateDestroy,
  evaluateMinionStatsInHand
} from '../../../../ai/evaluation';

const CONFIG = {
  MAX_COST_INCREASE: 2,
  DURABILITY_LOSS: 1
};

const getReservable = (card: AnyCard, sacrificed: MinionCard, maxCost: number) =>
  [...card.player.cardManager.discardPile].filter(
    (candidate): candidate is MinionCard =>
      isMinion(candidate) &&
      !candidate.equals(sacrificed) &&
      candidate.manaCost <= maxCost
  );

const getMaxCost = (sacrificed: MinionCard) =>
  sacrificed.manaCost + CONFIG.MAX_COST_INCREASE;

const canSacrifice = (card: AnyCard) => (ally: MinionCard) =>
  getReservable(card, ally, getMaxCost(ally)).length > 0;

const sacrifice: CardTargeting<ArtifactCard, MinionCard> = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(game, card, canSacrifice(card)),
  evaluate: (game, card, target) =>
    evaluateDestroy(game, card.player, target) +
    evaluateCardsGained(card.player, card.player)
};

export const soulGrimoire: ArtifactBlueprint = {
  id: 'soul-grimoire',
  name: 'Soul Grimoire',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/soul-grimoire'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 1,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  durability: 3,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    {
      id: 'soul-grimoire-ability',
      label: 'Sacrifice',
      description: dedent /*html*/ `
      Destroy an ally minion, then <rt-keyword>Reserve</rt-keyword> another minion from your discard pile that costs up to <rt-mana>${CONFIG.MAX_COST_INCREASE}</rt-mana> more than it. This loses ${CONFIG.DURABILITY_LOSS} durability.
      `,
      manaCost: 1,
      shouldExhaust: true,
      canUse: (game, card) =>
        singleAllyMinionTargetRules.canPlay(game, card, canSacrifice(card)),
      getTargets: (game, card) =>
        singleAllyMinionTargetRules.getTargets({
          game,
          card,
          label: 'Select an ally minion to destroy',
          predicate: canSacrifice(card),
          canCancel: true,
          timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(
            game,
            card,
            canSacrifice(card)
          ),
          aiHints: { shouldPick: pickTarget(sacrifice) }
        }),
      async onResolve(game, card, targets) {
        const target = targets.cards[0] as MinionCard;
        if (!target) return;

        // its cost on the board, before it loses its modifiers
        const maxCost = getMaxCost(target);
        await target.destroy(card);

        // what triggers on its destruction can change the discard pile
        const reservable = getReservable(card, target, maxCost);
        if (reservable.length > 0) {
          const result = await cardsInAllyDiscardPile.getTargets<MinionCard, false>(
            game,
            card,
            {
              player: card.player,
              predicate: candidate => reservable.some(minion => minion.equals(candidate)),
              label: 'Choose a minion to Reserve',
              timeoutFallback: [reservable[0]],
              canCancel: false,
              aiHints: {
                shouldPick: (_game, _player, candidate) =>
                  evaluateMinionStatsInHand(candidate as MinionCard)
              }
            }
          );
          if (!result.cancelled) {
            const [minion] = result.result[card.player.id].cards;
            await minion?.addToReserve();
          }
        }

        await card.loseDurability(CONFIG.DURABILITY_LOSS);
      },
      aiHints: targetedAbilityHints(sacrifice)
    }
  ],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: abilityArtifactPersona(sacrifice)
};
