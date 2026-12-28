import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, minionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { SpellDamage } from '../../../../utils/damage';
import { evaluateDamage, evaluateDestroy } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 1,
  HITS: 3
};

const getMinions = (game: Game, card: AnyCard) =>
  minionTargetRules.getCandidates(game, card, () => true);

/**
 * the worth of hitting the same minion several times
 */
const evaluateHits = (game: Game, card: AnyCard, target: MinionCard, hits: number) => {
  const damagePerHit = new SpellDamage(CONFIG.DAMAGE, card).getFinalAmount(target);
  if (hits === 0 || damagePerHit <= 0) return 0;
  return damagePerHit * hits >= target.remainingHp
    ? evaluateDestroy(game, card.player, target)
    : evaluateDamage(
        game,
        card.player,
        target,
        new SpellDamage(CONFIG.DAMAGE * hits, card)
      );
};

/**
 * the best worth of splitting hits among minions, for each number of hits from 0
 */
const evaluateBestSplits = (
  game: Game,
  card: AnyCard,
  minions: MinionCard[],
  hits: number
) =>
  minions.reduce(
    (best, minion) => {
      const values = best.map((_, count) => evaluateHits(game, card, minion, count));
      return best.map((_, total) =>
        Math.max(
          ...values.slice(0, total + 1).map((value, count) => value + best[total - count])
        )
      );
    },
    Array.from({ length: hits + 1 }, () => 0)
  );

// a minion is worth the best way to use the hits left, with at least one of them on it
const getTargeting = (hits: number): SpellTargeting<MinionCard> => ({
  getCandidates: getMinions,
  evaluate: (game, card, target) => {
    const others = getMinions(game, card).filter(minion => !minion.equals(target));
    const splits = evaluateBestSplits(game, card, others, hits - 1);
    return Math.max(
      ...splits.map(
        (value, hitsOnOthers) =>
          value + evaluateHits(game, card, target, hits - hitsOnOthers)
      )
    );
  }
});

export const shadowBlossom: SpellBlueprint<MinionCard> = {
  id: 'shadow-blossom',
  name: 'Shadow Blossom',
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to a minion, up to three times.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/shadow-blossom'),
  sounds: {
    play: 'sfx_spell_disintegrate'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f4_shadownova', animation: 'default' },
        { type: 'light', color: '#ff00ff', duration: 1760 }
      ]
    })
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
  canPlay: (game, card) => getMinions(game, card).length > 0,
  getTargets: (game, card) => {
    const minions = getMinions(game, card);
    return minionTargetRules.getTargets({
      game,
      card,
      min: 1,
      max: 1,
      allowRepeat: false,
      label: `Select a minion to deal ${CONFIG.DAMAGE} damage to (1/${CONFIG.HITS})`,
      predicate: () => true,
      timeoutFallback: [minions.find(minion => minion.isEnemy(card)) ?? minions[0]],
      canCancel: true,
      aiHints: { shouldPick: pickTarget(getTargeting(CONFIG.HITS)) }
    });
  },
  async onInit() {},
  async onPlay(game, card, targets) {
    await targets.cards[0]?.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));

    // the next targets are chosen one by one, once the previous damage is dealt
    for (let hit = 2; hit <= CONFIG.HITS; hit++) {
      if (!getMinions(game, card).length) return;
      const next = await minionTargetRules.getTargets({
        game,
        card,
        // running out of time stops there, like cancelling
        min: 0,
        max: 1,
        allowRepeat: false,
        label: `Select a minion to deal ${CONFIG.DAMAGE} damage to (${hit}/${CONFIG.HITS}), or cancel to stop`,
        predicate: () => true,
        timeoutFallback: [],
        canCancel: true,
        aiHints: { shouldPick: pickTarget(getTargeting(CONFIG.HITS - hit + 1)) }
      });
      const target = next.result?.cards[0];
      if (!target) return;
      await target.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));
    }
  },
  aiHints: targetedSpellPersona(getTargeting(CONFIG.HITS))
};
