import dedent from 'dedent';
import { evaluatePredict, evaluateStatBuff } from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onMoveTrait } from '../../../../ai/minion-traits';
import { TogglableModifierMixin } from '../../../../modifier/mixins/togglable.mixin';
import { EmpoweredModifier } from '../../../../modifier/modifiers/empowered.modifier';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { predict } from '../../../card-actions-utils';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  EMPOWERED_BUFF: { cmd: 1, atk: 1, hp: 1 }
};

const isEmpowered = (card: MinionCard) => card.modifiers.has(EmpoweredModifier);

export const loreweaver: MinionBlueprint = {
  id: 'loreweaver',
  name: 'Loreweaver',
  description: dedent /*html*/ `
  <rt-trigger>On Retreat</rt-trigger> <rt-keyword>Empower</rt-keyword> me.
  While <rt-keyword>Empowered</rt-keyword>, I have ${formatStatsBuff(CONFIG.EMPOWERED_BUFF)} and \n"<rt-trigger>On Move</rt-trigger> <rt-keyword>Predict</rt-keyword>."
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/neutral_loreweaver'),
  sounds: {
    play: 'sfx_spell_diretidefrenzy',
    attack: 'sfx_f4_engulfingshadow_attack_swing',
    dealDamage: 'sfx_f4_engulfingshadow_hit',
    takeDamage: 'sfx_f4_engulfingshadow_attack_impact',
    death: 'sfx_f4_engulfingshadow_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        fromlocation: 'battlefield',
        location: 'base',
        async handler() {
          if (isEmpowered(card)) return;
          await card.modifiers.add(new EmpoweredModifier(game, card));
        }
      })
    );

    await card.modifiers.add(
      new SimpleStatsBuffModifier('loreweaver-empowered-buff', game, card, {
        ...CONFIG.EMPOWERED_BUFF,
        mixins: [new TogglableModifierMixin(game, () => isEmpowered(card))]
      })
    );

    // only enabled once Empowered: the retreat that Empowers it does not count
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        async handler() {
          await predict(game, card);
        },
        mixins: [new TogglableModifierMixin(game, () => isEmpowered(card))]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onMoveTrait(
      (game, card) =>
        isEmpowered(card)
          ? 0
          : evaluateStatBuff(game, card.player, card, CONFIG.EMPOWERED_BUFF),
      { from: 'battlefield', to: 'base' }
    ),
    onMoveTrait((_game, card) =>
      isEmpowered(card) ? evaluatePredict(card.player, card.player) : 0
    )
  )
};
