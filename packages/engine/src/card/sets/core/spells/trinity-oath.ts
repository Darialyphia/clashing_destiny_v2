import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { battlefieldTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import {
  BATTLEFIELD_ZONES,
  evaluateCardsGained,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import {
  EnhanceModifier,
  isEnhanced
} from '../../../../modifier/modifiers/enhance.modifier';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

const CONFIG = {
  ENHANCE: 6
};

const evaluateOath = (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  const { cardManager } = card.player;
  const cards = Math.min(
    getMinionsAt(card.player, zone).length,
    cardManager.remainingCardsInMainDeck,
    // the Reserve has no limit
    isEnhanced(card) ? Infinity : cardManager.getRoomInHand(card)
  );
  return evaluateCardsGained(card.player, card.player, cards);
};

export const trinityOath: SpellBlueprint = {
  id: 'trinity-oath',
  name: 'Trinity Oath',
  description: dedent /*html*/ `
  <rt-keyword>Draw</rt-keyword> a card for each ally minion at target battlefield.
  <rt-keyword>Enhance ${CONFIG.ENHANCE}</rt-keyword>: <rt-keyword>Reserve</rt-keyword> them instead.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/trinity-oath'),
  sounds: {
    play: 'sfx_spell_forcebarrier'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f1_lasting_judgment',
          animation: 'default',
          offset: { x: 0, y: 60 }
        },
        { type: 'light', color: '#ffa03c', duration: 1920 },
        {
          sprite: 'fx_martyrdom',
          animation: 'default',
          offset: { x: 0, y: 11.25 },
          additive: true
        }
      ],
      castAt: chosenBattlefield
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (_game, card) =>
    BATTLEFIELD_ZONES.some(zone => getMinionsAt(card.player, zone).length > 0),
  getTargets: (game, card) =>
    battlefieldTargetRules.getTargets({
      game,
      card,
      label: 'Select a battlefield',
      canCancel: true,
      predicate: ({ space }) =>
        getMinionsAt(card.player, space.position.zone as BattlefieldZone).length > 0,
      aiHints: {
        shouldPick: space =>
          evaluateOath(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit(game, card) {
    await card.modifiers.add(new EnhanceModifier(game, card, { amount: CONFIG.ENHANCE }));
  },
  async onPlay(_game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    const { cardManager } = card.player;
    const allies = getMinionsAt(card.player, space.position.zone as BattlefieldZone);
    if (isEnhanced(card)) {
      await cardManager.drawIntoReserve(allies.length);
    } else {
      await cardManager.draw(allies.length);
    }
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateOath(game, card, zone)))
  )
};
