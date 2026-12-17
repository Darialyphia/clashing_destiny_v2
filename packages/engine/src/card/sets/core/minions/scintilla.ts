import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  singleMinionTargetRules,
  formatStatsBuff,
  isMinion
} from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { EmpoweredModifier } from '../../../../modifier/modifiers/empowered.modifier';
import { TogglableModifierMixin } from '../../../../modifier/mixins/togglable.mixin';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { VigilantModifier } from '../../../../modifier/modifiers/vigilant.modifier';
import { evaluateStatBuff } from '../../../../ai/evaluation';
import { OnScoreModifier } from '../../../../modifier/modifiers/on-score.modifier';
import { AbilityDamage } from '../../../../utils/damage';

const CONFIG = {
  DAMAGE: 2
};

export const scintilla: MinionBlueprint = {
  id: 'scintilla',
  name: 'Scintilla',
  description: dedent /*html*/ `
  <rt-keyword>Vigilant</rt-keyword>.
  <rt-keyword>On Score</rt-keyword>: I deal 2 damage to the enemy in front of me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/scintilla'),
  sounds: {
    play: 'sfx_spell_immolation_b',
    attack: 'sfx_neutral_redsynja_attack_swing',
    dealDamage: 'sfx_f2melee_attack_impact_1',
    takeDamage: 'sfx_f2melee_hit_2',
    death: 'sfx_f2melee_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnScoreModifier(game, card, {
        async handler() {
          const inFront = card.position?.inFront?.card;
          if (!inFront) return;
          if (!isMinion(inFront)) return;
          await inFront.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
        }
      })
    );

    await card.modifiers.add(new VigilantModifier(game, card, {}));
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
