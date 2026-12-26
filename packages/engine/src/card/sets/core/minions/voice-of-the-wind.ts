import dedent from 'dedent';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { stats } from '../../../../ai/ai-score';
import {
  evaluateMinionSummoned,
  evaluateRecurringEffect
} from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onEngageTrait } from '../../../../ai/minion-traits';
import type { Game } from '../../../../game/game';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { WhileOnBaseModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { winterMaerid } from './winter-maerid';

// what it brings each turn it stays in the base: an ally does not always retreat
const MAERID_VALUE = stats(1.5);

const isNonTokenAlly = (card: MinionCard, candidate: AnyCard) =>
  isMinion(candidate) &&
  candidate.isOnBoard &&
  candidate.isAlly(card) &&
  candidate.blueprint.rarity !== RARITIES.TOKEN &&
  !candidate.equals(card);

const leaveMaeridOnRetreat = (game: Game, card: MinionCard) =>
  new OnMoveModifier(game, card, {
    name: 'Voice of the Wind',
    description: 'On Retreat: summon a Winter Maerid in the space I left.',
    fromlocation: 'battlefield',
    location: 'base',
    async handler(event) {
      const space = event.data.from;
      // an ally it swapped positions with, or another effect, took the space
      if (!space.isEmpty) return;

      const maerid = await space.player.generateCard<MinionCard>(
        winterMaerid.id,
        card.isFoil,
        card.foilEffectId
      );
      await maerid.playImmediatelyAt(space, { shouldExhaust: false });
    }
  });

export const voiceOfTheWind: MinionBlueprint = {
  id: 'voice-of-the-wind',
  name: 'Voice of the Wind',
  description: dedent /*html*/ `
  <rt-location locations="base"></rt-location> My non-token allies have "<rt-trigger>On Retreat</rt-trigger> Summon a <rt-card>Winter Maerid</rt-card> in the space I left."
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/voice-of-the-wind'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_f6_voiceofthewind_attack_swing',
    dealDamage: 'sfx_f6_voiceofthewind_hit',
    takeDamage: 'sfx_f6_voiceofthewind_attack_impact',
    death: 'sfx_f6_voiceofthewind_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBaseModifier<MinionCard>('voice-of-the-wind', game, card, {
        mixins: [
          new CardAuraModifierMixin<MinionCard>(game, card, {
            isElligible: candidate => isNonTokenAlly(card, candidate),
            getModifiers: () => [leaveMaeridOnRetreat(game, card)]
          }),
          new AIEvaluationInterceptorMixin(game, {
            key: 'move',
            interceptor: (value, { player, minion, space }) =>
              isNonTokenAlly(card, minion) && minion.isOnBattlefield && space.isInBase
                ? value + evaluateMinionSummoned(card.player, player, winterMaerid)
                : value
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    {
      getAbilityThreat: (game, card, base) =>
        card.position?.isInBase
          ? base + evaluateRecurringEffect(game, MAERID_VALUE)
          : base
    },
    // its allies lose the effect when it leaves the base
    onEngageTrait(game => -evaluateRecurringEffect(game, MAERID_VALUE))
  )
};
