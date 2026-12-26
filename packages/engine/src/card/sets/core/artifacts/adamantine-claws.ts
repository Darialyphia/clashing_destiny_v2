import type { ArtifactBlueprint } from '../../../card-blueprint';
import { boostAbility } from '../../../artifact-boost-utils';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { ArtifactCard } from '../../../entities/artifact.entity';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { boostArtifactPersona, type MinionBoost } from '../../../../ai/artifact-personas';

const CONFIG = {
  BUFF: { cmd: 0, atk: 1, hp: 0 },
  BUFF_PER_DURABILITY_LOST: { cmd: 0, atk: 1, hp: 0 }
};

const getAttackBuff = (card: ArtifactCard) =>
  CONFIG.BUFF.atk +
  CONFIG.BUFF_PER_DURABILITY_LOST.atk * (card.maxDurability - card.remainingDurability);

const boost: MinionBoost = {
  getStats: card => ({ cmd: 0, atk: getAttackBuff(card) })
};

export const adamantineClaws: ArtifactBlueprint = {
  id: 'adamantine-claws',
  name: 'Adamantine Claws',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/adamantine-claws'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  durability: 3,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    boostAbility({
      id: 'adamantine-claws-ability',
      label: 'Empower',
      manaCost: 1,
      description: `Give an ally minion ${formatStatsBuff(CONFIG.BUFF)} this turn, and another ${formatStatsBuff(CONFIG.BUFF_PER_DURABILITY_LOST)} for each durability this has lost.`,
      boost,
      getModifiers(game, card) {
        // what it gives does not change when it loses durability afterwards
        const amount = getAttackBuff(card);
        return [
          new SimpleAttackBuffModifier('adamantine-claws-atk-buff', game, card, {
            amount,
            // two Claws can give different amounts
            isUnique: false
          })
        ];
      }
    })
  ],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: boostArtifactPersona(boost)
};
