import type { ArtifactBlueprint } from '../../../card-blueprint';
import { boostAbility } from '../../../artifact-boost-utils';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { boostArtifactPersona, type MinionBoost } from '../../../../ai/artifact-personas';

const CONFIG = {
  BUFF: { cmd: 1, atk: 1, hp: 0 }
};

const boost: MinionBoost = {
  getStats: () => CONFIG.BUFF
};

export const tutorialArclyteRegalia: ArtifactBlueprint = {
  id: 'tutorial-arclyte-regalia',
  name: 'Arclyte Regalia',
  description: '',
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('artifacts/arclyte-regalia'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.TOKEN,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  durability: 2,
  speed: CARD_SPEED.SLOW,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    boostAbility({
      id: 'tutorial-arclyte-regalia-ability',
      label: 'Empower',
      manaCost: 1,
      description: `Give an ally minion ${formatStatsBuff(CONFIG.BUFF)} this turn.`,
      boost,
      getModifiers: (game, card) => [
        new SimpleStatsBuffModifier(
          'tutorial-arclyte-regalia-buff',
          game,
          card,
          CONFIG.BUFF
        )
      ]
    })
  ],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: boostArtifactPersona(boost)
};
