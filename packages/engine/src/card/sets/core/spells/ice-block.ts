import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import {
  evaluateDestroy,
  evaluateStun,
  isThreatenedOnBattlefield
} from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';

const ICE_BLOCK_ID = 'ice-block';

// the opponent may have better to do than destroy the ally
const EXPECTED_ATTACK_CHANCE = 0.5;

const isTarget = (minion: MinionCard) => minion.isOnBattlefield;

const makeIceBlock = (game: Game, card: AnyCard) =>
  new Modifier<MinionCard>(ICE_BLOCK_ID, game, card, {
    name: 'Ice Block',
    description: 'I cannot be damaged this turn.',
    icon: 'icons/keyword-frozen',
    isUnique: true,
    mixins: [
      new MinionInterceptorModifierMixin(game, {
        key: 'receivedDamage',
        interceptor: () => 0,
        // after everything that changes the damage (Vulnerable...)
        priority: 100
      }),
      new UntilEndOfTurnModifierMixin(game),
      new RemoveOnLeaveBoardModifierMixin(game)
    ]
  });

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) => {
    const stun = evaluateStun(game, card.player, target);
    const zone = target.battlefield?.zone;
    if (target.isEnemy(card.player) || !zone) return stun;
    // an ally that already acted loses nothing to the stun
    return isThreatenedOnBattlefield(target, zone)
      ? stun - evaluateDestroy(game, card.player, target) * EXPECTED_ATTACK_CHANCE
      : stun;
  }
};

export const iceBlock: SpellBlueprint<MinionCard> = {
  id: ICE_BLOCK_ID,
  name: 'Ice Block',
  description: dedent /*html*/ `
  <rt-keyword>Stun</rt-keyword> a minion at a battlefield. It cannot be damaged this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/cryonic-prison'),
  sounds: {
    play: 'sfx_spell_icepillar'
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
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target?.isOnBoard) return;

    await target.modifiers.add(makeIceBlock(game, card));
    await target.modifiers.add(new StunnedModifier(game, card));
  },
  aiHints: targetedSpellPersona(targeting)
};
