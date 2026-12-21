import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { pickTarget } from '../../../../ai/targeting';
import { onEnterTargetTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { evaluateCardsGained, evaluateDestroy } from '../../../../ai/evaluation';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  CARDS_RESERVED: 2
};

const devour: MinionTargeting = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(game, card, ally => !ally.equals(card)),
  evaluate: (game, card, target) =>
    evaluateDestroy(game, card.player, target) +
    evaluateCardsGained(card.player, card.player, CONFIG.CARDS_RESERVED)
};

export const arcaneDevourer: MinionBlueprint = {
  id: 'arcane-devourer',
  name: 'Arcane Devourer',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> You may destroy an ally minion to <rt-keyword>Reserve</rt-keyword> ${CONFIG.CARDS_RESERVED} cards.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/arcane-devourer'),
  sounds: {
    play: 'sfx_f4_blacksolus_attack_swing',
    attack: 'sfx_f6_waterelemental_death',
    dealDamage: 'sfx_f2_celestialphantom_attack_impact',
    takeDamage: 'sfx_f1_windbladecommander_hit',
    death: 'sfx_f1_elyxstormblade_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 5,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const isOtherAlly = (minion: MinionCard) => !minion.equals(card);
          if (!singleAllyMinionTargetRules.canPlay(game, card, isOtherAlly)) return;

          const result = await singleAllyMinionTargetRules.getTargets({
            game,
            card,
            label: `Select an ally minion to destroy and Reserve ${CONFIG.CARDS_RESERVED} cards`,
            predicate: isOtherAlly,
            canCancel: true,
            timeoutFallback: [],
            aiHints: { shouldPick: pickTarget(devour) }
          });
          if (result.cancelled) return;
          const ally = result.result.cards[0];
          if (!ally) return;

          await ally.destroy(card);
          await card.player.cardManager.drawIntoReserve(CONFIG.CARDS_RESERVED);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEnterTargetTrait(devour, { optional: true })
  )
};
