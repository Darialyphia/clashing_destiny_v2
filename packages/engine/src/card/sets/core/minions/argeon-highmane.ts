import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { ShieldModifier } from '../../../../modifier/modifiers/shield.modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import type { MinionCard } from '../../../entities/minion.entity';
import { IntimidateModifier } from '../../../../modifier/modifiers/intimidate.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { LoyaltyModifier } from '../../../../modifier/modifiers/loyalty.modifier';

const CONFIG = {
  LOYALTY: 1
};

export const argeonHighmane: MinionBlueprint = {
  id: 'argeon-highmane',
  name: 'Argeon Highmane',
  description: dedent /*html*/ `
  <rt-keyword>Loyalty ${CONFIG.LOYALTY}</rt-keyword>, <rt-keyword>Shield</rt-keyword>.
  <rt-location locations="battlefield"></rt-location> My allies here have <rt-keyword>Intimidate</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/argeon-highmane'),
  sounds: {
    play: 'sfx_unit_deploy',
    attack: 'sfx_f1_general_attack_swing',
    dealDamage: 'sfx_f6_draugarlord_attack_impact_',
    takeDamage: 'sfx_f1_general_hit',
    death: 'sfx_f1general_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 8,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 6,
  commandment: 3,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new LoyaltyModifier(game, card, { amount: CONFIG.LOYALTY }));
    await card.modifiers.add(new ShieldModifier(game, card));
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('argeon-highmane-aura', game, card, {
        mixins: [
          new CardAuraModifierMixin(game, card, {
            isElligible(candidate) {
              // the Location and Secret here are allies too: only minions can have Intimidate
              return (
                isMinion(candidate) &&
                candidate.isAlly(card) &&
                candidate.location === card.location
              );
            },
            getModifiers() {
              return [new IntimidateModifier(game, card)];
            }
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
