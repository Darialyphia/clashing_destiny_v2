import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const tutorialSunforgeBallista: MinionBlueprint = {
  id: 'tutorial-sunforge-ballista',
  name: 'Sunforge Ballista',
  description: '',
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('minions/war-exorcist'),
  sounds: {
    play: 'sfx_spell_diretidefrenzy',
    attack: 'sfx_neutral_spiritscribe_attack_swing',
    dealDamage: 'sfx_neutral_spiritscribe_impact',
    takeDamage: 'sfx_neutral_spiritscribe_hit',
    death: 'sfx_neutral_spiritscribe_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 15,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 5,
  maxHp: 8,
  commandment: 3,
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
