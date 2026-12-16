import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { onEnterTrait } from '../../../../ai/minion-traits';
import { evaluateCardsGained } from '../../../../ai/evaluation';

export const chronomancer: MinionBlueprint = {
  id: 'chronomancer',
  name: 'Chronomancer',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger>: <rt-keyword>Reserve</rt-keyword> a copy of the last card you played this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/chronomancer'),
  sounds: {
    play: 'sfx_spell_icepillar_melt',
    attack: 'sfx_f6_seismicelemental_attack_impact',
    dealDamage: 'sfx_f2_lanternfox_death',
    takeDamage: 'sfx_neutral_golembloodshard_hit',
    death: 'sfx_f2_lanternfox_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    let cardToReserve: AnyCard | undefined;

    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        beforeSchedule: async () => {
          // once the handler runs, the last played card is the Chronomancer itself
          cardToReserve = card.player.cardTracker.lastPlayedCardThisTurn?.card;
        },
        async handler() {
          if (!cardToReserve) return;
          const copy = await card.player.generateCard(
            cardToReserve.blueprintId,
            cardToReserve.isFoil,
            cardToReserve.foilEffectId
          );
          await copy.addToReserve();
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // it copies the last card played this turn: worthless as the first card of the turn
    onEnterTrait((game, card) =>
      card.player.cardTracker.lastPlayedCardThisTurn
        ? evaluateCardsGained(card.player, card.player)
        : 0
    )
  )
};
