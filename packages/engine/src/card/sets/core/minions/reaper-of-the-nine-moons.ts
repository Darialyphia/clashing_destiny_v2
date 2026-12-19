import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnKillModifier } from '../../../../modifier/modifiers/on-kill.modifier';
import { onKillTrait } from '../../../../ai/minion-traits';
import { evaluateCardsGained } from '../../../../ai/evaluation';
import { FACTION_IDS } from '../../../factions/factions';

export const reaperOfTheNineMoons: MinionBlueprint = {
  id: 'reaper-of-the-nine-moons',
  name: 'Reaper of the Nine Moons',
  description: dedent /*html*/ `
  <rt-trigger>On Kill</rt-trigger> <rt-keyword>Reserve</rt-keyword> a copy of the destroyed minion.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/reaper-of-the-nine-moons'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_reaperninemoons_attack_swing',
    dealDamage: 'sfx_neutral_reaperninemoons_attack_impact',
    takeDamage: 'sfx_neutral_reaperninemoons_hit',
    death: 'sfx_neutral_reaperninemoons_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnKillModifier(game, card, {
        async handler(event) {
          const { blueprintId, isFoil, foilEffectId } = event.data.card;
          const copy = await card.player.generateCard(blueprintId, isFoil, foilEffectId);
          await copy.addToReserve();
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onKillTrait((game, card) => evaluateCardsGained(card.player, card.player))
  )
};
