import dedent from 'dedent';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { HatchModifier } from '../../../../modifier/modifiers/hatch.modifier';
import { StructureModifier } from '../../../../modifier/modifiers/structure.modifier';

export const egg: MinionBlueprint = {
  id: 'egg',
  name: 'Egg',
  description: dedent /*html*/ `
  <rt-keyword>Structure</rt-keyword>. At the start of the next turn, I hatch.
  `,
  dynamicDescription(_game, card) {
    const hatchling = card.modifiers.get(HatchModifier)?.blueprint;
    if (!hatchling) return this.description as string;
    return dedent /*html*/ `
  <rt-keyword>Structure</rt-keyword>. At the start of the next turn, I hatch into <rt-card>${hatchling.name}</rt-card>.
  `;
  },
  collectable: false,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/egg'),
  sounds: {
    play: 'sfx_screenshake',
    attack: 'sfx_neutral_coiledcrawler_attack_swing',
    dealDamage: 'sfx_neutral_coiledcrawler_attack_impact',
    takeDamage: 'sfx_neutral_coiledcrawler_hit',
    death: 'sfx_neutral_coiledcrawler_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 0,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 0,
  maxHp: 2,
  commandment: 0,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new StructureModifier(game, card));
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    // it is worth what hatches out of it
    getAbilityThreat: (_game, card, base) => {
      const blueprint = card.modifiers.get(HatchModifier)?.blueprint;
      return blueprint
        ? base + evaluateMinionSummoned(card.player, card.player, blueprint)
        : base;
    }
  })
};
