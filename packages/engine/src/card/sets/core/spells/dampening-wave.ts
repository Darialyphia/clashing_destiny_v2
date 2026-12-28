import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  formatStatsBuff,
  singleMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { isWall } from '../../../../modifier/modifiers/wall.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { OnAttackModifier } from '../../../../modifier/modifiers/on-attack.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { AI_SCORE } from '../../../../ai/ai-score';
import { canStillAct, evaluateStatBuff } from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import type { Player } from '../../../../player/player.entity';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DEBUFF: { cmd: -1, atk: 0, hp: 0 }
};

const getOtherMinionsHere = (minion: MinionCard) => {
  const zone = minion.battlefield?.zone;
  if (!zone) return [];
  return [
    ...getMinionsAt(minion.player, zone),
    ...getMinionsAt(minion.player.opponent, zone)
  ].filter(other => !other.equals(minion));
};

// hits the allies here too: those count against it
const evaluateWave = (game: Game, player: Player, minion: MinionCard) =>
  getOtherMinionsHere(minion).reduce(
    (total, other) =>
      total +
      evaluateStatBuff(game, player, other, {
        // influence never goes below 0
        cmd: Math.max(CONFIG.DEBUFF.cmd, -other.commandment)
      }),
    0
  );

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleMinionTargetRules.getCandidates(game, card),
  // its owner chooses when to attack: only worth it on an ally that can do it this turn
  evaluate: (game, card, target) => {
    const canAttack =
      target.isAlly(card) &&
      canStillAct(target) &&
      !isWall(target) &&
      getOtherMinionsHere(target).some(other => other.isEnemy(card));
    return canAttack ? evaluateWave(game, card.player, target) : AI_SCORE.PASS;
  }
};

export const dampeningWave: SpellBlueprint<MinionCard> = {
  id: 'dampening-wave',
  name: 'Dampening Wave',
  description: dedent /*html*/ `
  Give a minion "<rt-trigger>On Attack</rt-trigger>: all other minions here get ${formatStatsBuff(CONFIG.DEBUFF)}".
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/dampening-wave'),
  sounds: {
    play: 'sfx_spell_drainmorale'
  },
  fx: {
    play: spriteFx({
      applied: [
        { type: 'particles', colors: ['#99ff99', '#00ff00', '#00a600'] },
        {
          sprite: 'fx_cleanse',
          animation: 'ripples',
          offset: { x: 0, y: -22.5 },
          tint: '#00ff7d'
        },
        { sprite: 'fx_cleanse', animation: 'ripples', tint: '#00ff7d' }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.modifiers.add(
      new OnAttackModifier(game, card, {
        name: 'Dampening Wave',
        description: `On Attack: all other minions here get ${formatStatsBuff(CONFIG.DEBUFF)}.`,
        icon: 'icons/keyword-on-attack',
        groupKey: 'dampening-wave',
        async handler(_event, modifier) {
          for (const minion of getOtherMinionsHere(modifier.target)) {
            await minion.modifiers.add(
              new SimpleStatsBuffModifier('dampening-wave-debuff', game, card, {
                ...CONFIG.DEBUFF,
                name: 'Dampening Wave',
                mixins: [new RemoveOnLeaveBoardModifierMixin(game)]
              })
            );
          }
        },
        mixins: [
          new AIEvaluationInterceptorMixin<'attack', MinionCard>(game, {
            key: 'attack',
            interceptor: (value, { player, attacker }, modifier) =>
              attacker.equals(modifier.target)
                ? value + evaluateWave(game, player, attacker)
                : value
          }),
          new RemoveOnLeaveBoardModifierMixin(game)
        ]
      })
    );
  },
  aiHints: targetedSpellPersona(targeting)
};
