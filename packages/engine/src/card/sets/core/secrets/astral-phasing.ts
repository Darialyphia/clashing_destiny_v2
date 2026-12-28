import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import {
  evaluateDestroy,
  evaluateReady,
  isThreatenedOnBattlefield
} from '../../../../ai/evaluation';
import { secretSpriteFx } from '../../../sprite-fx';

// none when the minion cannot move there (Rooted...) or when the base is full
const getBaseSpace = (minion: MinionCard) =>
  minion.canMove
    ? minion.player.boardSide.base.find(space => minion.canMoveTo(space))
    : undefined;

export const astralPhasing = defineSecretBlueprint({
  id: 'astral-phasing',
  name: 'Astral Phasing',
  description: dedent /*html*/ `
  When an ally minion is attacked at this battlefield, cancel the attack, move that ally to your base and ready it.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/astral-phasing'),
  sounds: {
    play: 'sfx_unit_run_magical_4'
  },
  fx: {
    trigger: secretSpriteFx({
      applied: [
        { sprite: 'fx_plasma', animation: 'blueplasma', flipX: true },
        {
          sprite: 'fx_martyrdom',
          animation: 'default',
          offset: { x: 0, y: 11.25 },
          additive: true
        },
        { sprite: 'fx_plasma', animation: 'blueplasma', offset: { x: 0.05, y: 5.625 } }
      ],
      applyTo: (_game, _card, event) => [event.data.target]
    })
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: noTargets,
  async onInit() {},
  trigger: {
    eventName: GAME_EVENTS.AFTER_DECLARE_ATTACK_TARGET,
    filter(game, card, event) {
      return (
        event.data.target.isAlly(card) &&
        event.data.target.location === card.location &&
        !!getBaseSpace(event.data.target)
      );
    }
  },
  async onTrigger(game, card, event) {
    const { target } = event.data;
    const space = getBaseSpace(target);
    if (!space) return;

    // the attack fizzles when its target is no longer on the battlefield
    await target.moveToSpace(space);
    await target.wakeUp();
  },
  // saves an ally there, and lets it act again
  aiHints: secretPersona((game, card, zone) =>
    Math.max(
      0,
      ...card.player.minions
        .filter(ally => ally.location === zone && !!getBaseSpace(ally))
        .map(
          ally =>
            evaluateReady(game, card.player, ally) -
            (isThreatenedOnBattlefield(ally, zone)
              ? evaluateDestroy(game, card.player, ally)
              : 0)
        )
    )
  )
});
