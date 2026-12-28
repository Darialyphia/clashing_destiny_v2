import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleBattlefield } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { LocationCard } from '../../../entities/location.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  INFLUENCE_GAINED: 1,
  INFLUENCE_THRESHOLD: 5,
  MANA_GAINED: 1
};

export const augury: SpellBlueprint<LocationCard> = {
  id: 'augury',
  name: 'Augury',
  description: dedent /*html*/ `
  Gain ${CONFIG.INFLUENCE_GAINED} influence at a battlefield, then if you have ${CONFIG.INFLUENCE_THRESHOLD} or more influence here, <rt-keyword>Reserve</rt-keyword> a card and gain ${CONFIG.MANA_GAINED} mana.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/augury'),
  sounds: {
    play: 'sfx_spell_divineblood'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_teleportyelloworb', animation: 'default' },
        { type: 'light', color: '#ffa03c', duration: 1520 },
        { sprite: 'fx_f1_warsurge', animation: 'default' }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: () => true,
  getTargets: (game, card) =>
    singleBattlefield.getTargets({
      game,
      card,
      canCancel: true,
      predicate: () => true,
      aiHints: { shouldPick: () => 1 },
      label: 'Select a battlefield',
      timeoutFallback: []
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.battlefield!.gainScore(CONFIG.INFLUENCE_GAINED);
    if (target.battlefield!.commandmentScore >= CONFIG.INFLUENCE_THRESHOLD) {
      await card.player.cardManager.drawIntoReserve(1);
      await card.player.manaManager.gain(CONFIG.MANA_GAINED);
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
