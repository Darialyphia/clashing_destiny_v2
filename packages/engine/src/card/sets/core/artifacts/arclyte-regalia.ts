import type { ArtifactBlueprint } from '../../../card-blueprint';
import { boostAbility } from '../../../artifact-boost-utils';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { SimpleCommandmentBuffModifier } from '../../../../modifier/modifiers/simple-commandment-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { boostArtifactPersona, type MinionBoost } from '../../../../ai/artifact-personas';
import { ToughModifier } from '../../../../modifier/modifiers/tough.modifier';

const CONFIG = {
  BUFF: { cmd: 1, atk: 2, hp: 0 },
  TOUGH: 1
};

// the damage prevention is not evaluated
const boost: MinionBoost = {
  getStats: () => CONFIG.BUFF
};

export const arclyteRegalia: ArtifactBlueprint = {
  id: 'arclyte-regalia',
  name: 'Arclyte Regalia',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/arclyte-regalia'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  durability: 3,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    boostAbility({
      id: 'arclyte-regalia-ability',
      label: 'Empower',
      manaCost: 1,
      description: `This turn, give an ally minion ${formatStatsBuff(CONFIG.BUFF)} and <rt-keyword>Tough ${CONFIG.TOUGH}</rt-keyword>.`,
      boost,
      getModifiers: (game, card) => [
        new SimpleCommandmentBuffModifier('arclyte-regalia-cmd-buff', game, card, {
          amount: CONFIG.BUFF.cmd
        }),
        new SimpleAttackBuffModifier('arclyte-regalia-atk-buff', game, card, {
          amount: CONFIG.BUFF.atk
        }),
        new ToughModifier(game, card, {
          amount: CONFIG.TOUGH,
          // a type of its own: it ends with the turn without affecting the minion's own Tough
          auraType: 'arclyte-regalia-tough'
        })
      ]
    })
  ],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: boostArtifactPersona(boost)
};
