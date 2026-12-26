import type { ArtifactBlueprint } from '../../../card-blueprint';
import { boostAbility } from '../../../artifact-boost-utils';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { OnAttackModifier } from '../../../../modifier/modifiers/on-attack.modifier';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { boostArtifactPersona, type MinionBoost } from '../../../../ai/artifact-personas';
import {
  evaluateMinionThreatForAttack,
  evaluateStatBuff,
  predictCombat
} from '../../../../ai/evaluation';

const CONFIG = {
  BUFF: { cmd: 0, atk: 1, hp: 0 },
  DEBUFF: { cmd: -2, atk: -2, hp: 0 }
};

const boost: MinionBoost = {
  getStats: () => CONFIG.BUFF,
  // the defender retaliates with less Attack, and keeps the debuff if it survives
  evaluateAttackEffect(game, card, attacker, target, options) {
    const debuffed = { ...options, targetAtkBonus: CONFIG.DEBUFF.atk };
    const { targetDies } = predictCombat(attacker, target, debuffed);
    return (
      evaluateMinionThreatForAttack(game, attacker, target, debuffed) -
      evaluateMinionThreatForAttack(game, attacker, target, options) +
      (targetDies ? 0 : evaluateStatBuff(game, card.player, target, CONFIG.DEBUFF))
    );
  }
};

export const hexblade: ArtifactBlueprint = {
  id: 'hexblade',
  name: 'Hexblade',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/hexblade'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  durability: 3,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    boostAbility({
      id: 'hexblade-ability',
      label: 'Empower',
      manaCost: 1,
      description: `This turn, give an ally minion ${formatStatsBuff(CONFIG.BUFF)} and "<rt-trigger>On Attack</rt-trigger> Give the defender ${formatStatsBuff(CONFIG.DEBUFF)}."`,
      boost,
      getModifiers: (game, card) => [
        new SimpleAttackBuffModifier('hexblade-atk-buff', game, card, {
          amount: CONFIG.BUFF.atk
        }),
        new OnAttackModifier(game, card, {
          async handler(event) {
            await event.data.target.modifiers.add(
              new SimpleStatsBuffModifier('hexblade-debuff', game, card, {
                ...CONFIG.DEBUFF,
                name: 'Hexblade',
                mixins: [new RemoveOnLeaveBoardModifierMixin(game)]
              })
            );
          }
        })
      ]
    })
  ],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: boostArtifactPersona(boost)
};
