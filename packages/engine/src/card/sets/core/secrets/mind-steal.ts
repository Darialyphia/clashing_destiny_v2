import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { GAME_EVENTS } from '../../../../game/game.events';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import { evaluateCardsGained } from '../../../../ai/evaluation';
import { secretSpriteFx } from '../../../sprite-fx';

export const mindSteal = defineSecretBlueprint({
  id: 'mind-steal',
  name: 'Mind Steal',
  description: dedent /*html*/ `
  When your opponent plays a card, add a copy of that card to your hand.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/mind-steal'),
  sounds: {
    play: 'sfx_spell_flashreincarnation'
  },
  fx: {
    trigger: secretSpriteFx({
      cast: [
        { sprite: 'fx_f5_mindsteal', animation: 'default', offset: { x: 0, y: 45 } },
        { type: 'light', color: '#00ff7f', duration: 2240 }
      ]
    })
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: noTargets,
  async onInit() {},
  trigger: {
    eventName: GAME_EVENTS.CARD_AFTER_PLAY,
    filter(game, card, event) {
      const { card: played } = event.data;
      return (
        played.isEnemy(card) &&
        // Locations come into play on their own, nobody plays them from their hand
        played.kind !== CARD_KINDS.LOCATION &&
        !card.player.cardManager.isHandFull
      );
    }
  },
  async onTrigger(game, card, event) {
    const { blueprintId, isFoil, foilEffectId } = event.data.card;
    const copy = await card.player.generateCard(blueprintId, isFoil, foilEffectId);
    await copy.addToHand();
  },
  // the same wherever it is set: the opponent always ends up playing a card
  aiHints: secretPersona((game, card) => evaluateCardsGained(card.player, card.player))
});
