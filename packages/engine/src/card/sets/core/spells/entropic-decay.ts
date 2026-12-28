import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { battlefieldTargetRules, defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { CardAfterScoreEvent } from '../../../card.events';
import { GAME_EVENTS } from '../../../../game/game.events';
import { TURN_EVENTS } from '../../../../game/game.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

export const entropicDecay: SpellBlueprint = {
  id: 'entropicDecay',
  name: 'Entropic Decay',
  description: dedent /*html*/ `
  Give target battlefield "Whenever a minion scores here this turn, destroy it.".
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/entropic-decay'),
  sounds: {
    play: 'sfx_spell_entropicdecay'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'f3_fx_entropicdecay', animation: 'default', offset: { x: 0, y: 5 } },
        { type: 'light', color: '#ff9600', duration: 2640 },
        {
          sprite: 'fx_vortexswirl',
          animation: 'default',
          offset: { x: 0, y: 5 },
          tint: '#ffc832',
          reverse: true
        }
      ],
      applyTo: (...args) => [chosenBattlefield(...args)]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: game => battlefieldTargetRules.canPlay(game),
  getTargets: (game, card) =>
    battlefieldTargetRules.getTargets({
      game,
      card,
      aiHints: { shouldPick: () => 1 },
      label: 'Select a battlefield',
      canCancel: true
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    // "here" covers both sides of the chosen battlefield
    const zone = space.position.zone;

    const onScore = async (event: CardAfterScoreEvent) => {
      if (event.data.battlefield.zone !== zone) return;
      const scorer = event.data.card;
      if (!isMinion(scorer) || !scorer.isOnBoard) return;

      await scorer.destroy(card);
    };

    const cleanup = () => {
      game.off(GAME_EVENTS.AFTER_SCORE, onScore);
    };

    game.on(GAME_EVENTS.AFTER_SCORE, onScore);
    game.once(TURN_EVENTS.TURN_END, cleanup);
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
