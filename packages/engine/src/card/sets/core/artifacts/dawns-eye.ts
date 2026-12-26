import type { ArtifactBlueprint } from '../../../card-blueprint';
import { boostAbility } from '../../../artifact-boost-utils';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { VigilantModifier } from '../../../../modifier/modifiers/vigilant.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { boostArtifactPersona, type MinionBoost } from '../../../../ai/artifact-personas';

const CONFIG = {
  BUFF: { cmd: 0, atk: 2, hp: 0 }
};

// Vigilant is not evaluated
const boost: MinionBoost = {
  getStats: () => CONFIG.BUFF
};

export const dawnsEye: ArtifactBlueprint = {
  id: 'dawns-eye',
  name: "Dawn's Eye",
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/dawns-eye'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  durability: 1,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    boostAbility({
      id: 'dawns-eye-ability',
      label: 'Empower',
      manaCost: 2,
      description: `This turn, give an ally minion ${formatStatsBuff(CONFIG.BUFF)} and <rt-keyword>Vigilant</rt-keyword>.`,
      durabilityLoss: 0,
      boost,
      getModifiers: (game, card) => [
        new SimpleAttackBuffModifier('dawns-eye-atk-buff', game, card, {
          amount: CONFIG.BUFF.atk
        }),
        new VigilantModifier(game, card)
      ]
    })
  ],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: boostArtifactPersona(boost)
};
