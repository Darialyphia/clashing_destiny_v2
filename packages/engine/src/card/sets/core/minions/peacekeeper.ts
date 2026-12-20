import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { stats } from '../../../../ai/ai-score';
import { getMinionsAt } from '../../../../ai/minion-traits';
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
  <rt-location locations="battlefield"></rt-location> While I am ready and you have more influence than your opponent here, enemies here cannot attack.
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
  rarity: RARITIES.EPIC,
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
  aiHints: mergeMinionTraits(defaultAIMinion, {
    getAbilityThreat: (game, card, base) => base + evaluatePacify(card),
    // exhausted, it lets the enemies here attack again
    shouldScore: (game, card, base) => base - evaluatePacify(card),
    shouldAttack: (game, card, _target, base) => base - evaluatePacify(card)
  })
};

// an enemy that cannot attack loses about half of what its attack threatens
const PACIFIED_ATTACK_VALUE_MODIFIER = 0.5;

/**
 * what keeping the enemies here from attacking is worth, while it holds: ready, and winning its battlefield
 */
const evaluatePacify = (card: MinionCard) => {
  const battlefield = card.battlefield;
  if (!battlefield || card.isExhausted || !battlefield.isWinning) return 0;
  return getMinionsAt(card.player.opponent, battlefield.zone).reduce(
    (total, enemy) => total + stats(enemy.atk) * PACIFIED_ATTACK_VALUE_MODIFIER,
    0
  );
};
