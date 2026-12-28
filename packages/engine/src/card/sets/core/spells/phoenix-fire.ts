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
import { evaluateDamage } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 3
};

const isTarget = (minion: MinionCard) => minion.isOnBattlefield;

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, new SpellDamage(CONFIG.DAMAGE, card))
};

export const phoenixFire: SpellBlueprint<MinionCard> = {
  id: 'phoenixFire',
  name: 'Phoenix Fire',
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to an enemy minion at a battlefield.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/phoenix-fire'),
  sounds: {
    play: 'sfx_spell_phoenixfire'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_f2_phoenixfire', animation: 'default', offset: { x: 0, y: 22.5 } },
        { type: 'light', color: '#ff003c', duration: 1500 },
        { sprite: 'fx_firetornado', animation: 'default' }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleEnemyMinionTargetRules.canPlay(game, card, isTarget),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleEnemyTargetRules.defaultTimeoutFallback(game, card),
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

    await target.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));
  },
  aiHints: targetedSpellPersona(targeting)
};
