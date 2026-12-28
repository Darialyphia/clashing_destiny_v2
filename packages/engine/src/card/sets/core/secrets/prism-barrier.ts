import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { GAME_EVENTS } from '../../../../game/game.events';
import { ShieldModifier } from '../../../../modifier/modifiers/shield.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import {
  evaluateDestroy,
  evaluateStatBuff,
  isThreatenedOnBattlefield
} from '../../../../ai/evaluation';
import { secretSpriteFx } from '../../../sprite-fx';

// what the AI considers the Shield worth on an ally that would survive the attack anyway
const ESTIMATED_DAMAGE_PREVENTED = 2;

export const prismBarrier = defineSecretBlueprint({
  id: 'prism-barrier',
  name: 'Prism Barrier',
  description: dedent /*html*/ `
  When an ally minion is attacked at this battlefield, give it <rt-keyword>Shield</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/prism-barrier'),
  sounds: {
    play: 'sfx_spell_forcebarrier'
  },
  fx: {
    trigger: secretSpriteFx({
      cast: [{ sprite: 'fx_f1_aurynnexus', animation: 'default' }],
      castAt: (_game, _card, event) => event.data.target
    })
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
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
        event.data.target.isAlly(card) && event.data.target.location === card.location
      );
    }
  },
  async onTrigger(game, card, event) {
    await event.data.target.modifiers.add(new ShieldModifier(game, card));
  },
  // saves an ally there, or at least spares it some damage
  aiHints: secretPersona((game, card, zone) =>
    Math.max(
      0,
      ...card.player.minions
        .filter(ally => ally.location === zone)
        .map(ally =>
          isThreatenedOnBattlefield(ally, zone)
            ? -evaluateDestroy(game, card.player, ally)
            : evaluateStatBuff(game, card.player, ally, {
                hp: ESTIMATED_DAMAGE_PREVENTED
              })
        )
    )
  )
});
