import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion, formatStatsBuff } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import { statAuraTrait } from '../../../../ai/minion-traits';

const CONFIG = {
  ALLY_BUFF: { cmd: 0, atk: 1, hp: 0 }
};

export const swordOfAkrane: MinionBlueprint = {
  id: 'sword-of-akrane',
  name: 'Sword of Akrane',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> My allies here have ${formatStatsBuff(CONFIG.ALLY_BUFF)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/sword-of-akrane'),
  sounds: {
    play: 'sfx_unit_deploy_3',
    attack: 'sfx_f1_sunriser_attack_swing',
    dealDamage: 'sfx_f1_sunriser_attack_impact',
    takeDamage: 'sfx_f1_sunriser_hit_noimpact',
    death: 'sfx_neutral_dancingblades_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 5,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('sword-of-akrane', game, card, {
        mixins: [
          new CardAuraModifierMixin(game, card, {
            isElligible(candidate) {
              return (
                isMinion(candidate) &&
                !candidate.equals(card) &&
                candidate.isAlly(card) &&
                candidate.location === card.location
              );
            },
            getModifiers() {
              return [
                new SimpleStatsBuffModifier('sword-of-akrane-atk-buff', game, card, {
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
