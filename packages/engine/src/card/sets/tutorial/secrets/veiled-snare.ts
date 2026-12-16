import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { GAME_EVENTS } from '../../../../game/game.events';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import { evaluateDamage } from '../../../../ai/evaluation';

export const tutorialVeiledSnare = defineSecretBlueprint({
  id: 'tutorial-veiled-snare',
  name: 'Veiled Snare',
  description: dedent /*html*/ `
  When an enemy minion scores at this battlefield, deal 4 damage to it before its influence counts.
  `,
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('secrets/counterstrike'),
  sounds: {
    play: 'sfx_neutral_bluetipscorpion_attack_impact'
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.TOKEN,
  manaCost: 3,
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
    // before the score resolves: a minion it destroys adds no influence
    eventName: GAME_EVENTS.BEFORE_SCORE,
    filter(game, card, event) {
      return (
        isMinion(event.data.card) &&
        event.data.card.isAlive &&
        event.data.card.isEnemy(card) &&
        event.data.card.location === card.location
      );
    }
  },
  async onTrigger(game, card, event) {
    // the filter already checked it: this only narrows the type
    if (!isMinion(event.data.card)) return;
    await event.data.card.takeDamage(card, new SpellDamage(4, card));
  },
  // damages the enemy that scores there
  aiHints: secretPersona((game, card) =>
    Math.max(
      0,
      ...card.player.enemyMinions.map(enemy =>
        evaluateDamage(game, card.player, enemy, new SpellDamage(4, card))
      )
    )
  )
});
