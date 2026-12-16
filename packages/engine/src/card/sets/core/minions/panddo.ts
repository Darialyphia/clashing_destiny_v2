import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import type { MinionCard } from '../../../entities/minion.entity';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';

export const panddo: MinionBlueprint = {
  id: 'panddo',
  name: 'Panddo',
  description: dedent /*html*/ `I cannot be attacked.`,
  collectable: false,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/panddo'),
  sounds: {
    play: 'sfx_spell_deathstrikeseal',
    attack: 'sfx_f2_jadeogre_attack_swing',
    dealDamage: 'sfx_neutral_spelljammer_attack_impact',
    takeDamage: 'sfx_neutral_spelljammer_hit',
    death: 'sfx_neutral_spelljammer_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 0,
  maxHp: 2,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('panddo-cannot-be-attacked', game, card, {
        mixins: [
          new MinionInterceptorModifierMixin(game, {
            key: 'canBeAttacked',
            interceptor: () => false
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, { getThreatScore: () => 0 })
};
