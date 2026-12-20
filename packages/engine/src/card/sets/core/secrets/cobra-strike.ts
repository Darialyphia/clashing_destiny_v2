import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { GAME_EVENTS } from '../../../../game/game.events';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import { evaluateDamage } from '../../../../ai/evaluation';

const CONFIG = {
  DAMAGE: 3
};

export const cobraStrike = defineSecretBlueprint({
  id: 'cobra-strike',
  name: 'Cobra Strike',
  description: dedent /*html*/ `
  When an enemy minion declares an attack at this battlefield, deal ${CONFIG.DAMAGE} damage to it.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/cobra-strike'),
  sounds: {
    play: 'sfx_spell_twinstrike'
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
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
        event.data.attacker.isEnemy(card) &&
        event.data.attacker.location === card.location
      );
    }
  },
  async onTrigger(game, card, event) {
    await event.data.attacker.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));
  },
  // damages an enemy there, when it has an ally to attack
  aiHints: secretPersona((game, card, zone) => {
    if (!card.player.minions.some(ally => ally.location === zone)) return 0;

    return Math.max(
      0,
      ...card.player.enemyMinions
        .filter(enemy => enemy.location === zone)
        .map(enemy =>
          evaluateDamage(game, card.player, enemy, new SpellDamage(CONFIG.DAMAGE, card))
        )
    );
  })
});
