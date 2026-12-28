import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, noTargets } from '../../../card-utils';
import {
  CARD_KINDS,
  CARD_LOCATIONS,
  CARD_SETS,
  CARD_SPEED,
  RARITIES
} from '../../../card.enums';
import type { SecretCard } from '../../../entities/secret.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import { evaluateDestroy } from '../../../../ai/evaluation';
import { secretSpriteFx } from '../../../sprite-fx';

const getEnemyMinionsHere = (card: SecretCard) => {
  if (card.location === CARD_LOCATIONS.LEFT_BATTLEFIELD) {
    return card.player.opponent.minionsInLeftBattlefield;
  }
  if (card.location === CARD_LOCATIONS.RIGHT_BATTLEFIELD) {
    return card.player.opponent.minionsInRightBattlefield;
  }
  return [];
};

export const lostInTheDesert = defineSecretBlueprint({
  id: 'lost-in-the-desert',
  name: 'Lost in the Desert',
  description: dedent /*html*/ `
  At the end of the turn, if an enemy minion is alone here, destroy it.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/lost-in-the-desert'),
  sounds: {
    play: 'sfx_spell_phoenixfire'
  },
  fx: {
    trigger: secretSpriteFx({
      applied: [
        { sprite: 'fx_ringswirl', animation: 'default', tint: '#ffc832', flipY: true },
        { sprite: 'fx_f3_sandportal', animation: 'default' }
      ],
      applyTo: (_game, card) => getEnemyMinionsHere(card).slice(0, 1)
    })
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 1,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: noTargets,
  async onInit() {},
  trigger: {
    eventName: GAME_EVENTS.TURN_END,
    filter(game, card) {
      return getEnemyMinionsHere(card).length === 1;
    }
  },
  async onTrigger(game, card) {
    const [target] = getEnemyMinionsHere(card);
    if (!target) return;

    await target.destroy(card);
  },
  // only an enemy already alone there is a likely victim
  aiHints: secretPersona((game, card, zone) => {
    const enemiesHere = card.player.enemyMinions.filter(enemy => enemy.location === zone);
    return enemiesHere.length === 1
      ? evaluateDestroy(game, card.player, enemiesHere[0])
      : 0;
  })
});
