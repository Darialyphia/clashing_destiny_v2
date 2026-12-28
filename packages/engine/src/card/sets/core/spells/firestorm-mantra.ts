import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { battlefieldTargetingRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { LocationCard } from '../../../entities/location.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

export const firestormMantra: SpellBlueprint<LocationCard> = {
  id: 'firestormMantra',
  name: 'Firestorm Mantra',
  description: dedent /*html*/ `
  Steal influence on a battlefield equal to the amount of spells you played this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/firestorm-mantra'),
  sounds: {
    play: 'sfx_spell_voidpulse02'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_flamesphere',
          animation: 'default',
          offset: { x: 0, y: 7.5 },
          tint: '#ff643c'
        },
        { type: 'light', color: '#ff0001', duration: 3280 },
        {
          sprite: 'fx_f2_spiraltechnique02',
          animation: 'default',
          offset: { x: 0, y: 25 },
          reverse: true
        },
        {
          sprite: 'fx_ringswirl',
          animation: 'default',
          offset: { x: 0, y: 7.5 },
          tint: '#ffc832'
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.LEGENDARY,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: () => true,
  getTargets: (game, card) =>
    battlefieldTargetingRules.getTargets({
      game,
      card,
      timeoutFallback: [],
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const target = targets.cards[0];
    if (!target) return;
    const amountToSteal = card.player.cardTracker.getCardsPlayedThisTurnOfKind(
      CARD_KINDS.SPELL
    ).length;
    if (target.isAlly(card)) {
      await target.battlefield?.gainScore(amountToSteal);
      await target.battlefield?.opponentBattlefield.loseScore(amountToSteal);
    } else {
      await target.battlefield?.opponentBattlefield.gainScore(amountToSteal);
      await target.battlefield?.loseScore(amountToSteal);
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
