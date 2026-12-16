import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';

export const peacekeeper: MinionBlueprint = {
  id: 'peacekeeper',
  name: 'Peacekeeper',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> While I'm ready and you have more influence than your opponent here, enemies here cannot attack.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/peacekeeper'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_f1_oserix_attack_swing',
    dealDamage: 'sfx_f1_oserix_attack_impact',
    takeDamage: 'sfx_f1_oserix_hit',
    death: 'sfx_f1_oserix_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 5,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('peacekeeper-aura', game, card, {
        mixins: [
          new CardAuraModifierMixin(game, card, {
            isElligible(candidate) {
              return (
                isMinion(candidate) &&
                candidate.isEnemy(card) &&
                candidate.isOnBattlefield &&
                card.isOnBattlefield &&
                candidate.location === card.location &&
                !!card.battlefield?.isWinning &&
                !card.isExhausted
              );
            },
            getModifiers() {
              return [
                new Modifier<MinionCard>('peacekeeper-pacified', game, card, {
                  name: 'Pacified',
                  description: 'Cannot attack.',
                  mixins: [
                    new MinionInterceptorModifierMixin(game, {
                      key: 'canAttack',
                      interceptor: () => false
                    })
                  ]
                })
              ];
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
