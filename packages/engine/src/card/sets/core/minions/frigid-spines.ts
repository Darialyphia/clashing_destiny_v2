import dedent from 'dedent';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { VigilantModifier } from '../../../../modifier/modifiers/vigilant.modifier';
import { isWall, WallModifier } from '../../../../modifier/modifiers/wall.modifier';

export const frigidSpines: MinionBlueprint = {
  id: 'frigid-spines',
  name: 'Frigid Spines',
  description: dedent /*html*/ `
  <rt-keyword>Wall</rt-keyword>, <rt-keyword>Vigilant</rt-keyword>.
  `,
  // it can stop being a Wall
  dynamicDescription(_game, card) {
    return isWall(card as MinionCard)
      ? (this.description as string)
      : '<rt-keyword>Vigilant</rt-keyword>.';
  },
  collectable: false,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/frigid-spines'),
  sounds: {
    play: 'sfx_f6_ancientgrove_attack_impact',
    attack: 'sfx_f6_draugarlord_attack_swing_',
    dealDamage: 'sfx_f6_draugarlord_attack_impact_',
    takeDamage: 'sfx_f6_draugarlord_hit',
    death: 'sfx_neutral_golembloodshard_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 0,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 0,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new WallModifier(game, card));
    await card.modifiers.add(new VigilantModifier(game, card));
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
