import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleBattlefield } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { LocationCard } from '../../../entities/location.entity';
import { FACTION_IDS } from '../../../factions/factions';

export const augury: SpellBlueprint<LocationCard> = {
  id: 'augury',
  name: 'Augury',
  description: dedent /*html*/ `
  Gain 1 influence at a battlefield, then if you have 3 or more influence here, <rt-keyword>Reserve</rt-keyword> a card and gain 1 mana.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/augury'),
  sounds: {
    play: 'sfx_spell_divineblood'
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

    await target.battlefield!.gainScore(1);
    if (target.battlefield!.commandmentScore >= 3) {
      await card.player.cardManager.drawIntoReserve(1);
      await card.player.manaManager.gain(1);
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
