import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import { SpellDamage } from '../../../../utils/damage';
import { evaluateDamage } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 2,
  STUNNED_DAMAGE: 4
};

const isTarget = (minion: MinionCard) => minion.isOnBattlefield;

const makeDamage = (card: AnyCard, target: MinionCard) =>
  new SpellDamage(
    target.modifiers.has(StunnedModifier) ? CONFIG.STUNNED_DAMAGE : CONFIG.DAMAGE,
    card
  );

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, makeDamage(card, target))
};

export const frostfire: SpellBlueprint<MinionCard> = {
  id: 'frostfire',
  name: 'Frostfire',
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to a minion at a battlefield. If it is <rt-keyword>Stunned</rt-keyword>, this deals ${CONFIG.STUNNED_DAMAGE} damage instead.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/frost-fire'),
  sounds: {
    play: 'sfx_spell_icepillar'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_frozen', animation: 'default' },
        { sprite: 'fx_teleportblueorb', animation: 'default', offset: { x: 0, y: 7.5 } }
      ]
    })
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
  canPlay: (game, card) => singleMinionTargetRules.canPlay(game, card, isTarget),
  getTargets: (game, card) =>
    singleMinionTargetRules.getTargets({
      game,
      card,
      predicate: isTarget,
      timeoutFallback: singleMinionTargetRules.defaultTimeoutFallback(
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
