import type { ArtifactBlueprint } from '../../../card-blueprint';
import { boostAbility } from '../../../artifact-boost-utils';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { TogglableModifierMixin } from '../../../../modifier/mixins/togglable.mixin';
import { OverwhelmModifier } from '../../../../modifier/modifiers/overwhelm.modifier';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { boostArtifactPersona, type MinionBoost } from '../../../../ai/artifact-personas';

const CONFIG = {
  BUFF: { cmd: 0, atk: 1, hp: 0 }
};

// the Overwhelm against Stunned minions is not evaluated
const boost: MinionBoost = {
  getStats: () => CONFIG.BUFF
};

export const snowpiercer: ArtifactBlueprint = {
  id: 'snowpiercer',
  name: 'Snowpiercer',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/snowpiercer'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  durability: 2,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    boostAbility({
      id: 'snowpiercer-ability',
      label: 'Empower',
      manaCost: 1,
      description: `This turn, give an ally minion ${formatStatsBuff(CONFIG.BUFF)} and "When I attack a <rt-keyword>Stunned</rt-keyword> minion, I have <rt-keyword>Overwhelm</rt-keyword>."`,
      boost,
      getModifiers: (game, card, target) => [
        new SimpleAttackBuffModifier('snowpiercer-atk-buff', game, card, {
          amount: CONFIG.BUFF.atk
        }),
        new OverwhelmModifier(game, card, {
          modifierType: 'snowpiercer-overwhelm',
          mixins: [
            new TogglableModifierMixin(game, () => {
              const { attacker, defender } = game.combatSystem;
              return (
                !!attacker?.equals(target) && !!defender?.modifiers.has(StunnedModifier)
              );
            })
          ]
        })
      ]
    })
  ],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: boostArtifactPersona(boost)
};
