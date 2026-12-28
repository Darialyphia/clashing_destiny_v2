import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { GAME_EVENTS } from '../../../../game/game.events';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import { evaluateDamage } from '../../../../ai/evaluation';
import { secretSpriteFx } from '../../../sprite-fx';

export const tutorialHolyImmolation = defineSecretBlueprint({
  id: 'tutorial-holy-immolation',
  name: 'Holy Immolation',
  description: dedent /*html*/ `
  When an enemy minion attacks at this battlefield, deal 3 damage to it.
  `,
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('secrets/holy-immolation'),
  sounds: {
    play: 'sfx_f2_jadeogre_attack_impact'
  },
  fx: {
    trigger: secretSpriteFx({
      cast: [
        { sprite: 'fx_heavenlystrike', animation: 'default', offset: { x: 0, y: 85 } },
        {
          sprite: 'fx_vortexswirl',
          animation: 'default',
          offset: { x: 0, y: 7.5 },
          tint: '#ffc800'
        },
        { type: 'light', color: '#ffc800', duration: 3200 },
        {
          sprite: 'fx_f1_inmolation',
          animation: 'default',
          offset: { x: -2.5, y: -12.5 }
        }
      ],
      castAt: (_game, _card, event) => event.data.attacker
    })
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.TOKEN,
  manaCost: 3,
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
    // triggering on attack rather than on move: a minion destroyed in the middle of its move
    // stays displayed on the client
    eventName: GAME_EVENTS.AFTER_DECLARE_ATTACK_TARGET,
    filter(game, card, event) {
      return (
        event.data.attacker.isEnemy(card) &&
        event.data.attacker.location === card.location
      );
    }
  },
  async onTrigger(game, card, event) {
    // destroying the attacker here cancels the attack
    await event.data.attacker.takeDamage(card, new SpellDamage(3, card));
  },
  // damages the enemy that attacks there
  aiHints: secretPersona((game, card) =>
    Math.max(
      0,
      ...card.player.enemyMinions.map(enemy =>
        evaluateDamage(game, card.player, enemy, new SpellDamage(3, card))
      )
    )
  )
});
