import dedent from 'dedent';
import { IntimidateModifier } from '../../../../modifier/modifiers/intimidate.modifier';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt, isMinion } from '../../../card-utils';
import type { MinionCard } from '../../../entities/minion.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { VulnerableModifier } from '../../../../modifier/modifiers/vulnerable.modifier';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { statAuraTrait } from '../../../../ai/minion-traits';

const CONFIG = {
  VULNERABLE: 2
};

export const klaxon: MinionBlueprint = {
  id: 'klaxon',
  name: 'Klaxon',
  description: dedent /*html*/ `
  <rt-keyword>Intimidate</rt-keyword>.
  <rt-location locations="battlefield"></rt-location> Enemies here have <rt-keyword>Vulnerable ${CONFIG.VULNERABLE}</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/klaxon'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_f2_celestialphantom_attack_swing',
    dealDamage: 'sfx_f2_celestialphantom_attack_impact',
    takeDamage: 'sfx_f2_celestialphantom_hit',
    death: 'sfx_f2_celestialphantom_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 5,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new IntimidateModifier(game, card));
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('klaxon', game, card, {
        mixins: [
          new CardAuraModifierMixin<MinionCard>(game, card, {
            isElligible: candidate =>
              isMinion(candidate) &&
              candidate.isEnemy(card) &&
              candidate.location === card.location,
            getModifiers: () => [
              new VulnerableModifier(game, card, {
                amount: CONFIG.VULNERABLE,
                auraType: 'klaxon-vulnerable'
              })
            ]
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // every hit they take deals more: at least as good as them losing that much health
    statAuraTrait({ hp: -CONFIG.VULNERABLE }, 'enemies')
  )
};
