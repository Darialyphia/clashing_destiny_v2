import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { GAME_EVENTS } from '../../../../game/game.events';
import { DAMAGE_TYPES } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import { evaluateCommandmentGain } from '../../../../ai/evaluation';
import { secretSpriteFx } from '../../../sprite-fx';

export const lastStand = defineSecretBlueprint({
  id: 'last-stand',
  name: 'Last Stand',
  description: dedent /*html*/ `
  When an ally minion is attacked and destroyed at this battlefield, gain influence here equal to its Influence.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/last-stand'),
  sounds: {
    play: 'sfx_spell_warsurge'
  },
  fx: {
    trigger: secretSpriteFx({
      applied: [
        { sprite: 'fx_f1_sunbloom', animation: 'default', offset: { x: 0, y: 25 } },
        { type: 'light', color: '#ffffff', duration: 2080 },
        { sprite: 'fx_teleportblueorb', animation: 'default' },
        { sprite: 'fx_f1_warsurge', animation: 'default' }
      ],
      applyTo: (_game, _card, event) => [event.data.card]
    })
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: noTargets,
  async onInit() {},
  trigger: {
    eventName: GAME_EVENTS.CARD_AFTER_TAKE_DAMAGE,
    filter(game, card, event) {
      return (
        event.data.card.isAlly(card) &&
        event.data.card.location === card.location &&
        event.data.isFatal &&
        event.data.damage.type === DAMAGE_TYPES.COMBAT &&
        !!game.combatSystem.defender?.equals(event.data.card)
      );
    }
  },
  async onTrigger(game, card, event) {
    const target = event.data.card;

    await target.battlefield!.gainScore(target.commandment);
  },
  // the influence of the ally that falls there
  aiHints: secretPersona((game, card, zone) =>
    Math.max(
      0,
      ...card.player.minions
        .filter(ally => ally.location === zone)
        .map(ally =>
          evaluateCommandmentGain(game, card.player, zone, ally.commandment, {
            excluded: [ally]
          })
        )
    )
  )
});
