import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { InstantModifier } from '../../../../modifier/modifiers/instant.modifier';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import { evaluateStun } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';

const CONFIG = {
  STUN: 2
};

const isTarget = (minion: MinionCard) => minion.isOnBattlefield;

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) => evaluateStun(game, card.player, target, CONFIG.STUN)
};

export const flashFreeze: SpellBlueprint<MinionCard> = {
  id: 'flash-freeze',
  name: 'Flash Freeze',
  description: dedent /*html*/ `
  <rt-keyword>Instant</rt-keyword>.
  <rt-keyword>Stun ${CONFIG.STUN}</rt-keyword> an enemy minion at a battlefield.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/flash-freeze'),
  sounds: {
    play: 'sfx_f6_icebeetle_death'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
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
  async onInit(game, card) {
    await card.modifiers.add(new InstantModifier(game, card));
  },
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target?.isOnBoard) return;

    await target.modifiers.add(new StunnedModifier(game, card, { amount: CONFIG.STUN }));
  },
  aiHints: targetedSpellPersona(targeting)
};
