import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const tutorialXaanSentry: MinionBlueprint = {
  id: 'tutorial-xaan-sentry',
  name: 'Xaan Sentry',
  description: '',
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('minions/kaido-assasin'),
  sounds: {
    play: 'sfx_spell_deathstrikeseal',
    attack: 'sfx_f2_kaidoassassin_attack_swing',
    dealDamage: 'sfx_f2_kaidoassassin_attack_impact',
    takeDamage: 'sfx_f2_kaidoassassin_hit',
    death: 'sfx_f2_kaidoassassin_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit() {},
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    shouldScore: () => 1,
    getThreatScore: () => 1
  }
};
