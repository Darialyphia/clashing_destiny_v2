import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { wraithling } from './wraithling';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  INFLUENCE_PER_WRAITHLING: 1
};

export const blackSolus: MinionBlueprint = {
  id: 'black-solus',
  name: 'Black Solus',
  description: dedent /*html*/ `
  I have ${formatStatsBuff({ cmd: CONFIG.INFLUENCE_PER_WRAITHLING, atk: 0, hp: 0 })} for each ally <rt-card>Wraithling</rt-card> at the same location as me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/black-solus'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_f4_blacksolus_attack_swing',
    dealDamage: 'sfx_f4_blacksolus_attack_impact',
    takeDamage: 'sfx_f4_blacksolus_hit',
    death: 'sfx_f4_blacksolus_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 5,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 6,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('black-solus', game, card, {
        mixins: [
          new MinionInterceptorModifierMixin(game, {
            key: 'commandment',
            interceptor: value => {
              const wraithlings = card.player.minions.filter(
                minion =>
                  minion.blueprintId === wraithling.id &&
                  minion.location === card.location
              );
              return value + wraithlings.length * CONFIG.INFLUENCE_PER_WRAITHLING;
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
