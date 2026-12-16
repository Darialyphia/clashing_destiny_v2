import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion, isSpell } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import {
  WhileOnBattlefieldModifier,
  WhileOnBoardModifier
} from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { SimpleManacostModifier } from '../../../../modifier/modifiers/simple-manacost-modifier';
import { Modifier } from '../../../../modifier/modifier.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  SPELL_TAX: 1
};

export const archonSpellbinder: MinionBlueprint = {
  id: 'archon-spellbinder',
  name: 'Archon Spellbinder',
  description: dedent /*html*/ `
  Enemy spells cost ${CONFIG.SPELL_TAX} more.
  <rt-location locations="battlefield"></rt-location> Enemy spells can't target me or my allies here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/archon-spellbinder'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_archonspellbinder_attack_swing',
    dealDamage: 'sfx_neutral_archonspellbinder_attack_impact',
    takeDamage: 'sfx_neutral_archonspellbinder_hit',
    death: 'sfx_neutral_archonspellbinder_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 7,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 7,
  commandment: 3,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('archon-spellbinder-tax', game, card, {
        mixins: [
          new CardAuraModifierMixin(game, card, {
            isElligible: candidate => isSpell(candidate) && candidate.isEnemy(card),
            getModifiers: () => [
              new SimpleManacostModifier('archon-spellbinder-tax', game, card, {
                amount: CONFIG.SPELL_TAX
              })
            ]
          })
        ]
      })
    );

    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('archon-spellbinder-ward', game, card, {
        mixins: [
          new CardAuraModifierMixin(game, card, {
            isElligible: candidate =>
              isMinion(candidate) &&
              candidate.isAlly(card) &&
              candidate.isOnSameBattlefieldAs(card),
            getModifiers: () => [
              new Modifier<MinionCard>('archon-spellbinder-ward', game, card, {
                name: 'Spellbound',
                description: "Enemy spells can't target this.",
                mixins: [
                  new MinionInterceptorModifierMixin(game, {
                    key: 'canBeTargeted',
                    interceptor: (value, { source }) =>
                      value && !(isSpell(source) && source.isEnemy(card))
                  })
                ]
              })
            ]
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    shouldScore: () => 1,
    getThreatScore: () => 1
  }
};
