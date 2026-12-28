import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import { ToughModifier } from '../../../../modifier/modifiers/tough.modifier';
import {
  evaluateDestroy,
  evaluateStun,
  isThreatenedOnBattlefield
} from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  STUN: 4,
  TOUGH: 2
};

// the opponent may have better to do than destroy the ally
const EXPECTED_ATTACK_CHANCE = 0.5;

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) => {
    // an ally that already acted loses nothing to the stun
    const stun = evaluateStun(game, card.player, target, CONFIG.STUN);
    const zone = target.battlefield?.zone;
    const isSaved =
      !!zone &&
      isThreatenedOnBattlefield(target, zone) &&
      // against a single attack, Tough is worth as much Health
      !isThreatenedOnBattlefield(target, zone, CONFIG.TOUGH);

    return isSaved
      ? stun - evaluateDestroy(game, card.player, target) * EXPECTED_ATTACK_CHANCE
      : stun;
  }
};

export const iceBlock: SpellBlueprint<MinionCard> = {
  id: 'ice-block',
  name: 'Ice Block',
  description: dedent /*html*/ `
  <rt-keyword>Stun ${CONFIG.STUN}</rt-keyword> a minion, and give it <rt-keyword>Tough ${CONFIG.TOUGH}</rt-keyword> this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/cryonic-prison'),
  sounds: {
    play: 'sfx_spell_icepillar'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f6_hailstoneprison', animation: 'default', reverse: true },
        {
          sprite: 'fx_teleportblueorb',
          animation: 'default',
          offset: { x: 0, y: -12.5 },
          flipY: true
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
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
    if (!target?.isOnBoard) return;

    await target.modifiers.add(new StunnedModifier(game, card, { amount: CONFIG.STUN }));
    await target.modifiers.add(
      new ToughModifier<MinionCard>(game, card, {
        amount: CONFIG.TOUGH,
        // a type of its own: it ends with the turn without taking the minion's own Tough away
        auraType: 'ice-block-tough',
        mixins: [
          new UntilEndOfTurnModifierMixin(game),
          new RemoveOnLeaveBoardModifierMixin(game)
        ]
      })
    );
  },
  aiHints: targetedSpellPersona(targeting)
};
