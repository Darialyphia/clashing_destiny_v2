import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion, formatStatsBuff } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { ProtectorModifier } from '../../../../modifier/modifiers/protector.modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import { statAuraTrait } from '../../../../ai/minion-traits';

const CONFIG = {
  ALLY_BUFF: { cmd: 2, atk: 2, hp: 0 }
};

export const grandmasterZir: MinionBlueprint = {
  id: 'grandmaster-zir',
  name: 'Grandmaster Zir',
  description: dedent /*html*/ `
  <rt-keyword>Flanking</rt-keyword>, <rt-keyword>Protector</rt-keyword>.
  <rt-location locations="battlefield"></rt-location> My allies here have ${formatStatsBuff(CONFIG.ALLY_BUFF)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/grandmaster-zir'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_f1_grandmasterzir_attack_swing',
    dealDamage: 'sfx_f1_grandmasterzir_attack_impact',
    takeDamage: 'sfx_f1_grandmasterzir_hit',
    death: 'sfx_f1_grandmasterzir_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 7,
  manaSupply: 1,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 6,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new ProtectorModifier(game, card));
    await card.modifiers.add(new FlankingModifier(game, card));
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('grandmaster-zir-aura', game, card, {
        mixins: [
          new CardAuraModifierMixin(game, card, {
            isElligible(candidate) {
              return (
                isMinion(candidate) &&
                candidate.isAlly(card) &&
                !candidate.equals(card) &&
                candidate.location === card.location
              );
            },
            getModifiers() {
              return [
                new SimpleStatsBuffModifier('grandmaster-zir-buff', game, card, {
                  ...CONFIG.ALLY_BUFF
                })
              ];
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, statAuraTrait(CONFIG.ALLY_BUFF, 'allies'))
};
