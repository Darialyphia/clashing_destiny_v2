import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateCommandmentGain } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const isTarget = (minion: MinionCard) => minion.isOnBattlefield;

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) =>
    evaluateCommandmentGain(
      game,
      card.player,
      target.battlefield!.zone,
      target.commandment
    )
};

export const enthrall: SpellBlueprint<MinionCard> = {
  id: 'enthrall',
  name: 'Enthrall',
  description: dedent /*html*/ `
  Choose an enemy minion at a battlefield. You gain influence there equal to its influence.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/enthrall'),
  sounds: {
    play: 'sfx_spell_warsurge'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f1_lionheartblessing',
          animation: 'default',
          offset: { x: 0, y: 45 }
        },
        { type: 'light', color: '#ffa03c', duration: 2160 }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleEnemyMinionTargetRules.canPlay(game, card, isTarget),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isTarget
      ),
      canCancel: true,
      predicate: isTarget,
      aiHints: {
        shouldPick: pickTarget(targeting)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    const allyBattlefield = target.battlefield?.opponentBattlefield;
    if (!allyBattlefield) return;

    await allyBattlefield.gainScore(target.commandment);
  },
  aiHints: targetedSpellPersona(targeting)
};
