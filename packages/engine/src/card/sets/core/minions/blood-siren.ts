import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt, formatStatsBuff, isMinion } from '../../../card-utils';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import type { BoardSpace } from '../../../../board/board-space.entity';
import type { Game } from '../../../../game/game';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { getEnemyInFront } from '../../../../ai/minion-traits';
import { evaluateStatBuff } from '../../../../ai/evaluation';

const CONFIG = {
  BUFF: { cmd: 1, atk: 1, hp: 0 },
  DEBUFF: { cmd: -1, atk: -1, hp: 0 }
};

const evaluateDrainAt = (game: Game, card: MinionCard, space: BoardSpace | null) => {
  const enemy = space && getEnemyInFront(card, space);
  if (!enemy) return 0;
  return (
    evaluateStatBuff(game, card.player, card, CONFIG.BUFF) +
    evaluateStatBuff(game, card.player, enemy, CONFIG.DEBUFF)
  );
};

export const bloodSiren: MinionBlueprint = {
  id: 'blood-siren',
  name: 'Blood Siren',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> While there is an enemy minion in front of me, it has ${formatStatsBuff(CONFIG.DEBUFF)} and I have ${formatStatsBuff(CONFIG.BUFF)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/blood-siren'),
  sounds: {
    play: 'sfx_f4_blacksolus_attack_swing',
    attack: 'sfx_f4_siren_attack_swing',
    dealDamage: 'sfx_f4_siren_attack_impact',
    takeDamage: 'sfx_f4_siren_hit',
    death: 'sfx_f4_siren_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    const isInFrontOfMe = (other: AnyCard) =>
      isMinion(other) &&
      other.isEnemy(card) &&
      !!card.position?.inFront?.card?.equals(other);
    const isDraining = () => {
      const inFront = card.position?.inFront?.card;
      return !!inFront && isInFrontOfMe(inFront);
    };

    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('blood-siren', game, card, {
        mixins: [
          new CardAuraModifierMixin<MinionCard>(game, card, {
            isElligible: isInFrontOfMe,
            getModifiers: () => [
              new SimpleStatsBuffModifier('blood-siren-debuff', game, card, CONFIG.DEBUFF)
            ]
          }),
          new MinionInterceptorModifierMixin(game, {
            key: 'commandment',
            interceptor: value => (isDraining() ? value + CONFIG.BUFF.cmd : value)
          }),
          new MinionInterceptorModifierMixin(game, {
            key: 'atk',
            interceptor: value => (isDraining() ? value + CONFIG.BUFF.atk : value)
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    shouldMove: (game, card, space, base) =>
      base +
      evaluateDrainAt(game, card, space) -
      evaluateDrainAt(game, card, card.position)
  })
};
