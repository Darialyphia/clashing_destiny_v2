import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt } from '../../../card-utils';
import type { MinionCard } from '../../../entities/minion.entity';
import { AirdropModifier } from '../../../../modifier/modifiers/airdrop.modifier';
import { CleaveModifier } from '../../../../modifier/modifiers/cleave.modifier';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { cleaveTrait } from '../../../../ai/minion-traits';

const CONFIG = {
  CLEAVE: 3
};

export const makantorWarbeast: MinionBlueprint = {
  id: 'makantor-warbeast',
  name: 'Makantor Warbeast',
  description: dedent /*html*/ `
  <rt-keyword>Airdrop</rt-keyword>, <rt-keyword>Cleave ${CONFIG.CLEAVE}</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/makantor-warbeast'),
  sounds: {
    play: 'sfx_neutral_jaxtruesight_attack_impact',
    attack: 'sfx_neutral_makantorwarbeast_attack_swing',
    dealDamage: 'sfx_neutral_makantorwarbeast_attack_impact',
    takeDamage: 'sfx_neutral_makantorwarbeast_hit',
    death: 'sfx_neutral_makantorwarbeast_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 5,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 4,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new AirdropModifier<MinionCard>(game, card));
    await card.modifiers.add(new CleaveModifier(game, card, { amount: CONFIG.CLEAVE }));
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, cleaveTrait(CONFIG.CLEAVE))
};
