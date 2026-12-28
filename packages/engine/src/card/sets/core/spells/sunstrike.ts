import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { SpellDamage } from '../../../../utils/damage';
import { evaluateDamage } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

// the influence of the player casting it, where the enemy is
const getDamage = (target: MinionCard) =>
  Math.max(0, target.battlefield?.opponentCommandmentScore ?? 0);

const isTarget = (minion: MinionCard) => getDamage(minion) > 0;

const makeDamage = (card: AnyCard, target: MinionCard) =>
  new SpellDamage(getDamage(target), card);

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, makeDamage(card, target))
};

export const sunstrike: SpellBlueprint<MinionCard> = {
  id: 'sunstrike',
  name: 'Sunstrike',
  description: dedent /*html*/ `
  Deal damage to an enemy minion at a battlefield equal to your influence there.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/sun-strike'),
  sounds: {
    play: 'sfx_f2_jadeogre_attack_impact'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_heavenlystrike',
          animation: 'default',
          offset: { x: 120, y: -15 },
          rotation: 90
        },
        {
          sprite: 'fx_heavenlystrike',
          animation: 'default',
          offset: { x: -120, y: -15 },
          flipX: true,
          rotation: -90
        },
        { sprite: 'fx_f1_decimate', animation: 'default', offset: { x: 0, y: -12.5 } },
        { type: 'light', color: '#ffa03c', duration: 1520 }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 3,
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
      predicate: isTarget,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isTarget
      ),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.takeDamage(card, makeDamage(card, target));
  },
  aiHints: targetedSpellPersona(targeting)
};
