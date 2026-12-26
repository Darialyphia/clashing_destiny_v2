import dedent from 'dedent';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { stats } from '../../../../ai/ai-score';
import {
  BATTLEFIELD_ZONES,
  canStillAct,
  evaluateCommandmentGain,
  evaluateCommandmentLoss,
  evaluateRecurringEffect
} from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { getMinionsAt, onMoveTrait } from '../../../../ai/minion-traits';
import type { Game } from '../../../../game/game';
import type { Player } from '../../../../player/player.entity';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

// what keeping the opponent from scoring at a battlefield is worth each turn it stays there
const LOCK_VALUE = stats(1.5);

// what it changes this turn by standing in a zone: the influence enemies cannot score there anymore, minus its allies'
const evaluateLockAt = (game: Game, card: MinionCard, zone?: string) => {
  const battlefield = BATTLEFIELD_ZONES.find(candidate => candidate === zone);
  if (!battlefield) return 0;

  const getLockedCommandment = (player: Player) =>
    getMinionsAt(player, battlefield)
      .filter(minion => !minion.equals(card) && canStillAct(minion))
      .reduce((total, minion) => total + minion.commandment, 0);

  const amount =
    getLockedCommandment(card.player.opponent) - getLockedCommandment(card.player);
  return (
    evaluateCommandmentGain(game, card.player, battlefield, amount) +
    evaluateCommandmentLoss(game, card.player, battlefield, -amount)
  );
};

export const ghostSeraphim: MinionBlueprint = {
  id: 'ghost-seraphim',
  name: 'Ghost Seraphim',
  description: dedent /*html*/ `
  <rt-keyword>Flanking</rt-keyword>.
  <rt-location locations="battlefield"></rt-location> Other minions cannot score here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/ghost-seraphim'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_sai_attack_swing',
    dealDamage: 'sfx_neutral_sai_attack_impact',
    takeDamage: 'sfx_neutral_gro_hit',
    death: 'sfx_neutral_yun_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 7,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 6,
  commandment: 3,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new FlankingModifier(game, card));
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('ghost-seraphim', game, card, {
        mixins: [
          new CardAuraModifierMixin<MinionCard>(game, card, {
            isElligible: candidate =>
              isMinion(candidate) &&
              candidate.location === card.location &&
              !candidate.equals(card),
            getModifiers: () => [
              new Modifier<MinionCard>('ghost-seraphim-blocked', game, card, {
                name: 'Ghost Seraphim',
                description: 'I cannot score here.',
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
            interceptor: (value, { minion, zone }) =>
              zone === card.location && !minion.equals(card) ? 0 : value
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
        card.isOnBattlefield ? base + evaluateRecurringEffect(game, LOCK_VALUE) : base
    },
    // it frees the battlefield it leaves
    onMoveTrait(
      (game, card, space) =>
        evaluateLockAt(game, card, space.position.zone) -
        evaluateLockAt(game, card, card.location)
    )
  )
};
