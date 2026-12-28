import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  formatStatsBuff,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import {
  CARD_KINDS,
  CARD_LOCATIONS,
  CARD_SETS,
  CARD_SPEED,
  RARITIES
} from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { GAME_EVENTS } from '../../../../game/game.events';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import {
  evaluateDestroy,
  evaluateMinionSummoned,
  isThreatenedOnBattlefield
} from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  BUFF: { cmd: 1, atk: 1, hp: 1 }
};

// before the minions that come back by themselves, like Gibbet: this one is free and buffs them
const REBIRTH_PRIORITY = 1;

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleAllyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) => {
    const { player } = card;
    const loss = evaluateDestroy(game, player, target);
    const zone = target.battlefield?.zone;
    // a minion the enemy could destroy anyway costs nothing to give up
    const isDoomed = !!zone && isThreatenedOnBattlefield(target, zone);
    const { atk, commandment, maxHp } = target.blueprint;
    const reborn = {
      atk: atk + CONFIG.BUFF.atk,
      commandment: commandment + CONFIG.BUFF.cmd,
      maxHp: maxHp + CONFIG.BUFF.hp
    };

    return (
      (isDoomed ? Math.max(0, loss) : loss) +
      // it comes back too late to act this turn
      evaluateMinionSummoned(player, player, reborn, { exhausted: true })
    );
  }
};

export const consumingRebirth: SpellBlueprint<MinionCard> = {
  id: 'consuming-rebirth',
  name: 'Consuming Rebirth',
  description: dedent /*html*/ `
  Destroy an ally minion. At the end of the turn, summon it from your discard pile in your base with ${formatStatsBuff(CONFIG.BUFF)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/consuming-rebirth'),
  sounds: {
    play: 'sfx_spell_flashreincarnation'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_crossslash', animation: 'default', tint: '#c80064' },
        {
          sprite: 'fx_f4_consumingrebirth',
          animation: 'default',
          offset: { x: 0, y: 7.5 }
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 2,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleAllyMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleAllyMinionTargetRules.getTargets({
      game,
      card,
      label: 'Select an ally minion to destroy',
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.destroy(card);

    const rebirth = async () => {
      // it left the discard pile since, or went to the opponent's: it was only under the player's control
      if (target.location !== CARD_LOCATIONS.DISCARD_PILE || !target.isAlly(card)) return;
      const space = card.player.boardSide.base.find(space => space.isEmpty);
      if (!space) return;

      await game.emit(
        GAME_EVENTS.CARD_EFFECT_TRIGGERED,
        new CardEffectTriggeredEvent({
          card,
          message: `Consuming Rebirth brings back ${target.blueprint.name}.`
        })
      );
      await target.playImmediatelyAt(space, { shouldExhaust: false });
      await target.modifiers.add(
        new SimpleStatsBuffModifier('consuming-rebirth', game, card, {
          ...CONFIG.BUFF,
          mixins: [new RemoveOnLeaveBoardModifierMixin(game)]
        })
      );
    };
    game.once(GAME_EVENTS.TURN_END, rebirth, REBIRTH_PRIORITY);
  },
  aiHints: targetedSpellPersona(targeting)
};
