import dedent from 'dedent';
import type { ArtifactBlueprint } from '../../../card-blueprint';
import { boostAbility } from '../../../artifact-boost-utils';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { ArtifactCard } from '../../../entities/artifact.entity';
import { OnDeathModifier } from '../../../../modifier/modifiers/on-death.modifier';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { boostArtifactPersona, type MinionBoost } from '../../../../ai/artifact-personas';

const CONFIG = {
  BUFF: { cmd: 0, atk: 2, hp: 0 }
};

const boost: MinionBoost = {
  getStats: () => CONFIG.BUFF
};

export const staffOfYkir: ArtifactBlueprint = {
  id: 'staff-of-ykir',
  name: 'Staff of Ykir',
  description: dedent /*html*/ `
  <rt-trigger>On Destroyed</rt-trigger>: return this to your hand.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/staff-of-ykir'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  durability: 2,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    boostAbility({
      id: 'staff-of-ykir-ability',
      label: 'Empower',
      manaCost: 1,
      description: `Give an ally minion ${formatStatsBuff(CONFIG.BUFF)} this turn.`,
      boost,
      getModifiers: (game, card) => [
        new SimpleAttackBuffModifier('staff-of-ykir-atk-buff', game, card, {
          amount: CONFIG.BUFF.atk
        })
      ]
    })
  ],
  canPlay: () => true,
  async onInit(game, card) {
    await card.modifiers.add(
      new OnDeathModifier<ArtifactCard>(game, card, {
        async handler() {
          await card.addToHand();
        }
      })
    );
  },
  async onPlay() {},
  aiHints: boostArtifactPersona(boost)
};
