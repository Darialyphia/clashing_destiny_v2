import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isSpell } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { onEnterTrait } from '../../../../ai/minion-traits';
import { evaluateCardsGained } from '../../../../ai/evaluation';

export const calligrapher: MinionBlueprint = {
  id: 'calligrapher',
  name: 'Calligrapher',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Draw a spell.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/calligrapher'),
  sounds: {
    play: 'sfx_spell_deathstrikeseal',
    attack: 'sfx_f2_jadeogre_attack_swing',
    dealDamage: 'sfx_f2_jadeogre_attack_impact',
    takeDamage: 'sfx_f2_jadeogre_hit',
    death: 'sfx_f2_jadeogre_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 2,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          await card.player.cardManager.drawWithFilter(1, isSpell);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEnterTrait((game, card) => evaluateCardsGained(card.player, card.player))
  )
};
