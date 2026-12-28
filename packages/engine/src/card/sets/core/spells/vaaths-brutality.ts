import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { SpellDamage } from '../../../../utils/damage';
import {
  BATTLEFIELD_ZONES,
  evaluateCommandmentGain,
  evaluateDamage
} from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 2
};

// it still has to walk there before scoring, which leaves the opponent time to answer
const FROM_BASE_VALUE_MODIFIER = 0.5;

const evaluateInfluence = (game: Game, minion: MinionCard) => {
  const gained = minion.atk - minion.commandment;
  if (minion.isExhausted || gained <= 0) return 0;
  if (minion.battlefield) {
    return evaluateCommandmentGain(game, minion.player, minion.battlefield.zone, gained);
  }

  const reachable = BATTLEFIELD_ZONES.filter(
    zone =>
      minion.canMoveManually &&
      minion.potentialMoveTargets.some(space => space.position.zone === zone)
  );
  return (
    Math.max(
      0,
      ...reachable.map(zone => evaluateCommandmentGain(game, minion.player, zone, gained))
    ) * FROM_BASE_VALUE_MODIFIER
  );
};

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleAllyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) => {
    const damage = new SpellDamage(CONFIG.DAMAGE, card);
    const cost = evaluateDamage(game, card.player, target, damage);
    const isDestroyed = damage.getFinalAmount(target) >= target.remainingHp;
    return isDestroyed ? cost : cost + evaluateInfluence(game, target);
  }
};

export const vaathsBrutality: SpellBlueprint<MinionCard> = {
  id: 'vaaths-brutality',
  name: "Vaath's Brutality",
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to an ally minion. Its influence is equal to its Attack this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/vaaths-brutality'),
  sounds: {
    play: 'sfx_division_crest_outline_reveal'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_searingchasm', animation: 'default' },
        { sprite: 'fx_f5_manaburn', animation: 'default' },
        { type: 'light', color: '#ff7d32', duration: 1920 }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleAllyMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleAllyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));
    if (!target.isAlive) return;

    await target.modifiers.add(
      new Modifier<MinionCard>('vaaths-brutality', game, card, {
        name: "Vaath's Brutality",
        description: 'My influence is equal to my Attack this turn.',
        icon: 'icons/keyword-commandment-buff',
        isUnique: true,
        mixins: [
          new MinionInterceptorModifierMixin(game, {
            key: 'commandment',
            interceptor: () => target.atk
          }),
          new UntilEndOfTurnModifierMixin(game),
          new RemoveOnLeaveBoardModifierMixin(game)
        ]
      })
    );
  },
  aiHints: targetedSpellPersona(targeting)
};
