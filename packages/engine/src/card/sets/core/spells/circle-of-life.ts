import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  singleEnemyMinionTargetRules,
  singleEnemyTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateCommandmentGain, evaluateDamage } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import type { AnyCard } from '../../../entities/card.entity';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 3,
  INFLUENCE_GAINED: 3
};

const isTarget = (card: AnyCard) => (minion: MinionCard) =>
  minion.isEnemy(card) && minion.isOnBattlefield;

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(game, card, isTarget(card)),
  evaluate: (game, card, target) => {
    const damage = new SpellDamage(CONFIG.DAMAGE, card);
    const isDestroyed = damage.getFinalAmount(target) >= target.remainingHp;
    return (
      evaluateDamage(game, card.player, target, damage) +
      evaluateCommandmentGain(
        game,
        card.player,
        target.battlefield!.zone,
        CONFIG.INFLUENCE_GAINED,
        { excluded: isDestroyed ? [target] : [] }
      )
    );
  }
};

export const circleOfLife: SpellBlueprint<MinionCard> = {
  id: 'circleOfLife',
  name: 'Circle of Life',
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to an enemy minion at a battlefield. Gain ${CONFIG.INFLUENCE_GAINED} influence here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/circle-of-life'),
  sounds: {
    play: 'sfx_neutral_spelljammer_attack_swing'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f1_circlelife', animation: 'default' },
        { type: 'light', color: '#ffa03c', duration: 4080 }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 6,
  manaSupply: 2,
  level: 4,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) =>
    singleEnemyMinionTargetRules.canPlay(game, card, isTarget(card)),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleEnemyTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      predicate: isTarget(card),
      aiHints: {
        shouldPick: pickTarget(targeting)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    const battlefield = target.battlefield!.opponentBattlefield;

    await target.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));
    await battlefield.gainScore(CONFIG.INFLUENCE_GAINED);
  },
  aiHints: targetedSpellPersona(targeting)
};
