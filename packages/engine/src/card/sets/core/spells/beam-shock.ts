import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import { VulnerableModifier } from '../../../../modifier/modifiers/vulnerable.modifier';
import type { Player } from '../../../../player/player.entity';
import {
  canStillAct,
  evaluateDestroy,
  evaluateExhaust,
  predictCombat
} from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';

const CONFIG = {
  VULNERABLE: 2
};

// the opponent acts before the kill it sets up
const EXPECTED_KILL_CHANCE = 0.5;

const isTarget = (minion: MinionCard) => minion.isOnBattlefield;

// whether an ally there could only destroy the enemy once it is Vulnerable
const opensAKill = (player: Player, target: MinionCard) =>
  player.minions.some(
    ally =>
      ally.location === target.location &&
      canStillAct(ally) &&
      target.canBeAttacked(ally) &&
      !predictCombat(ally, target).targetDies &&
      ally.atk > 0 &&
      predictCombat(ally, target, { targetHpBonus: -CONFIG.VULNERABLE }).targetDies
  );

const evaluateKill = (game: Game, player: Player, target: MinionCard) =>
  opensAKill(player, target)
    ? evaluateDestroy(game, player, target) * EXPECTED_KILL_CHANCE
    : 0;

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(game, card, isTarget),
  // one or the other: damage ends the stun
  evaluate: (game, card, target) =>
    Math.max(
      evaluateExhaust(game, card.player, target),
      evaluateKill(game, card.player, target)
    )
};

export const beamShock: SpellBlueprint<MinionCard> = {
  id: 'beam-shock',
  name: 'Beam Shock',
  description: dedent /*html*/ `
  <rt-keyword>Stun</rt-keyword> an enemy minion at a battlefield. It has <rt-keyword>Vulnerable ${CONFIG.VULNERABLE}</rt-keyword> this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/beam-shock'),
  sounds: {
    play: 'sfx_neutral_alcuinloremaster_attack_impact'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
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
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.modifiers.add(new StunnedModifier(game, card));
    await target.modifiers.add(
      new VulnerableModifier(game, card, {
        amount: CONFIG.VULNERABLE,
        // a type of its own: it ends with the turn without taking another source's stacks away
        auraType: 'beam-shock-vulnerable',
        mixins: [new UntilEndOfTurnModifierMixin(game)]
      })
    );
  },
  aiHints: targetedSpellPersona(targeting)
};
