import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  singleMinionTargetRules,
  formatStatsBuff
} from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { EmpoweredModifier } from '../../../../modifier/modifiers/empowered.modifier';
import { TogglableModifierMixin } from '../../../../modifier/mixins/togglable.mixin';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { VigilantModifier } from '../../../../modifier/modifiers/vigilant.modifier';
import { evaluateStatBuff } from '../../../../ai/evaluation';

const CONFIG = {
  EMPOWERED_BUFF: { cmd: 1, atk: 1, hp: 1 }
};

export const scintilla: MinionBlueprint = {
  id: 'scintilla',
  name: 'Scintilla',
  description: dedent /*html*/ `
  While <rt-keyword>Empowered</rt-keyword>, I have ${formatStatsBuff(CONFIG.EMPOWERED_BUFF)} and <rt-keyword>Vigilant</rt-keyword>.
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
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [
    {
      id: 'scintilla-empower',
      label: 'Empower Scintilla',
      description: 'Empower me.',
      manaCost: 3,
      canUse: (game, card) => !card.modifiers.has(EmpoweredModifier),
      getTargets: (game, card) =>
        singleMinionTargetRules.getTargets({
          game,
          card,
          predicate: minion => minion.equals(card),
          aiHints: {
            shouldPick: () => 1
          },
          timeoutFallback: []
        }),
      async onResolve(game, card) {
        await card.modifiers.add(new EmpoweredModifier(game, card));
      },
      aiHints: {
        // Vigilant is not valued
        shouldUse: (game, card) =>
          evaluateStatBuff(game, card.player, card, CONFIG.EMPOWERED_BUFF)
      }
    }
  ],
  async onInit(game, card) {
    await card.modifiers.add(
      new SimpleStatsBuffModifier('solarius-stats-buff', game, card, {
        ...CONFIG.EMPOWERED_BUFF,
        mixins: [
          new TogglableModifierMixin(game, () => card.modifiers.has(EmpoweredModifier))
        ]
      })
    );

    await card.modifiers.add(
      new VigilantModifier(game, card, {
        mixins: [
          new TogglableModifierMixin(game, () => card.modifiers.has(EmpoweredModifier))
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
