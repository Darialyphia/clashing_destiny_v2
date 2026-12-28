import dedent from 'dedent';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { DoubleAttackModifier } from '../../../../modifier/modifiers/double-attack.modifier';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import { countPredictionsThisTurn } from '../../../card-actions-utils';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';

const getDescription = (soFar = '') => dedent /*html*/ `
  <rt-keyword>Flanking</rt-keyword>, <rt-keyword>Double Attack</rt-keyword>.
  I cost X less, where X is the number of times you <rt-keyword>Predicted</rt-keyword> this turn${soFar}.
`;

export const astralCrusader: MinionBlueprint = {
  id: 'astral-crusader',
  name: 'Astral Crusader',
  description: getDescription(),
  dynamicDescription: (game, card) =>
    getDescription(` (${countPredictionsThisTurn(game, card.player)} so far)`),
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/astral-crusader'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_sai_attack_swing',
    dealDamage: 'sfx_neutral_sai_attack_impact',
    takeDamage: 'sfx_neutral_gro_hit',
    death: 'sfx_neutral_yun_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 8,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 7,
  commandment: 3,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new FlankingModifier(game, card));
    await card.modifiers.add(new DoubleAttackModifier(game, card));
    await card.modifiers.add(
      new Modifier<MinionCard>('astral-crusader-discount', game, card, {
        mixins: [
          new MinionInterceptorModifierMixin(game, {
            key: 'manaCost',
            interceptor: value =>
              value === null
                ? value
                : Math.max(0, value - countPredictionsThisTurn(game, card.player))
          })
        ]
      })
    );
  },
  async onPlay() {},
  // the discount is in its cost; predicting first to lower it is not evaluated
  aiHints: defaultAIMinion
};
