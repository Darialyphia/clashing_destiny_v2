import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';

import {
  defaultCardArt,
  emptyBoardSpaceTargetRules,
  noTargets,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import {
  CARD_KINDS,
  CARD_LOCATIONS,
  CARD_SETS,
  CARD_SPEED,
  RARITIES
} from '../../../card.enums';
import { GAME_EVENTS } from '../../../../game/game.events';
import { BackstabModifier } from '../../../../modifier/modifiers/backstab.modifier';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import { evaluateReady, evaluateStatBuff } from '../../../../ai/evaluation';
import { secretSpriteFx } from '../../../sprite-fx';

const CONFIG = {
  BACKSTAB: 2
};

export const obscuringBlow = defineSecretBlueprint({
  id: 'obscuring-blow',
  name: 'Obscuring Blow',
  description: dedent /*html*/ `
  When an enemy minion scores at this battlefield, move an ally in base to this battlefield,  ready it, and give it <rt-keyword>Backstab ${CONFIG.BACKSTAB}</rt-keyword> this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/obscuring-blow'),
  sounds: {
    play: 'sfx_neutral_khymera_death'
  },
  fx: {
    trigger: secretSpriteFx({
      cast: [
        { sprite: 'fx_f2_backstab', animation: 'default' },
        { sprite: 'fx_fireslash', animation: 'default', flipX: true }
      ]
    })
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: noTargets,
  async onInit() {},
  trigger: {
    eventName: GAME_EVENTS.AFTER_SCORE,
    filter(game, card, event) {
      return (
        event.data.card.isEnemy(card) &&
        event.data.card.location === card.location &&
        !!card.battlefield?.spaces.some(space => space.isEmpty) &&
        singleAllyMinionTargetRules.canPlay(
          game,
          card,
          minion => minion.location === CARD_LOCATIONS.BASE
        )
      );
    }
  },
  async onTrigger(game, card) {
    const targetResult = await singleAllyMinionTargetRules.getTargets({
      game,
      card,
      canCancel: false,
      predicate: minion => minion.location === CARD_LOCATIONS.BASE,
      timeoutFallback: [],
      aiHints: {
        shouldPick: () => 1
      }
    });
    if (targetResult.cancelled) return;
    const [target] = targetResult.result.cards;
    if (!target) return;

    const destinationResult = await emptyBoardSpaceTargetRules.getTargets({
      game,
      card,
      canCancel: false,
      predicate: space =>
        space.player.equals(card.player) && space.position.zone === card.location,
      label: 'Select a space to move the minion to.',
      aiHints: {
        shouldPick: () => 1
      }
    });

    if (destinationResult.cancelled) return;

    const [destination] = destinationResult.result.spaces;
    await target.moveToSpace(destination);
    await target.wakeUp();
    await target.modifiers.add(
      new BackstabModifier(game, card, {
        amount: CONFIG.BACKSTAB,
        mixins: [new UntilEndOfTurnModifierMixin(game)]
      })
    );
  },
  // an ally from base joins the fight there, ready and hitting harder
  aiHints: secretPersona((game, card) =>
    Math.max(
      0,
      ...card.player.minions
        .filter(ally => ally.location === CARD_LOCATIONS.BASE)
        .map(
          ally =>
            evaluateReady(game, card.player, ally) +
            evaluateStatBuff(
              game,
              card.player,
              ally,
              { atk: CONFIG.BACKSTAB },
              { thisTurnOnly: true }
            )
        )
    )
  )
});
