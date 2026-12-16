import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { ZealModifier } from '../../../../modifier/modifiers/zeal.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { CleaveModifier } from '../../../../modifier/modifiers/cleave.modifier';
import { zealTrait } from '../../../../ai/minion-traits';
import { stats } from '../../../../ai/ai-score';

const CONFIG = {
  ZEAL: 2,
  CLEAVE: 1
};

export const eonboundRecruit: MinionBlueprint = {
  id: 'eonbound-recruit',
  name: 'Eonbound Recruit',
  description: dedent /*html*/ `
  <rt-keyword>Zeal ${CONFIG.ZEAL}</rt-keyword>: I have <rt-keyword>Cleave ${CONFIG.CLEAVE}</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/eonbound-recruit'),
  sounds: {
    play: 'sfx_spell_immolation_b',
    attack: 'sfx_f1_silverguardsquire_attack_swing',
    dealDamage: 'sfx_f1_silverguardsquire_attack_impact',
    takeDamage: 'sfx_f1_silverguardsquire_hit',
    death: 'sfx_f1_silverguardsquire_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 3,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 2,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new ZealModifier('eonbound-recruit-zeal', game, card, {
        amount: CONFIG.ZEAL,
        zealedModifiers: [new CleaveModifier(game, card, { amount: CONFIG.CLEAVE })]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // Cleave hits more minions, about as good as an extra attack point per point of Cleave
    zealTrait(CONFIG.ZEAL, () => stats(CONFIG.CLEAVE))
  )
};
