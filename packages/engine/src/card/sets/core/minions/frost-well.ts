import dedent from 'dedent';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { ProtectorModifier } from '../../../../modifier/modifiers/protector.modifier';
import { isWall, WallModifier } from '../../../../modifier/modifiers/wall.modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';

const EFFECT = /*html*/ `<rt-location locations="battlefield"></rt-location> The minion in front of me has "I can't score."`;

export const frostWell: MinionBlueprint = {
  id: 'frost-well',
  name: 'Frost Well',
  description: dedent /*html*/ `
  <rt-keyword>Wall</rt-keyword>, <rt-keyword>Protector</rt-keyword>.
  ${EFFECT}
  `,
  // it can stop being a Wall
  dynamicDescription(_game, card) {
    return isWall(card as MinionCard)
      ? (this.description as string)
      : `<rt-keyword>Protector</rt-keyword>.\n${EFFECT}`;
  },
  collectable: false,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/frost-well'),
  sounds: {
    play: 'sfx_spell_icepillar',
    attack: 'sfx_neutral_golembloodshard_attack_swing',
    dealDamage: 'sfx_neutral_golembloodshard_attack_impact',
    takeDamage: 'sfx_neutral_golembloodshard_hit',
    death: 'sfx_neutral_golembloodshard_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 0,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 0,
  maxHp: 1,
  commandment: 0,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    const isInFrontOfMe = (other: AnyCard) =>
      !!card.position?.inFront?.card?.equals(other);

    await card.modifiers.add(new WallModifier(game, card));
    await card.modifiers.add(new ProtectorModifier<MinionCard>(game, card));
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('frost-well', game, card, {
        mixins: [
          new CardAuraModifierMixin<MinionCard>(game, card, {
            isElligible: candidate => isMinion(candidate) && isInFrontOfMe(candidate),
            getModifiers: () => [
              new Modifier<MinionCard>('frost-well-blocked', game, card, {
                name: 'Frost Well',
                description: "I can't score.",
                icon: 'icons/keyword-cannot',
                mixins: [
                  new MinionInterceptorModifierMixin(game, {
                    key: 'canScore',
                    interceptor: () => false
                  })
                ]
              })
            ]
          }),
          new AIEvaluationInterceptorMixin(game, {
            key: 'commandment',
            // it can still move away to score at the other battlefield
            interceptor: (value, { minion, zone }) =>
              zone === card.location && isInFrontOfMe(minion) ? 0 : value
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
