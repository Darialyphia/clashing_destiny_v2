import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { battlefieldTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import type { Player } from '../../../../player/player.entity';
import {
  BATTLEFIELD_ZONES,
  evaluateCardsGained,
  evaluateCommandmentGain,
  getBattlefield,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

const CONFIG = {
  INFLUENCE_LOST: 2,
  CARDS_RESERVED: 1
};

const evaluateReserve = (owner: Player, player: Player) =>
  evaluateCardsGained(
    owner,
    player,
    Math.min(CONFIG.CARDS_RESERVED, owner.cardManager.remainingCardsInMainDeck)
  );

const evaluateGaze = (game: Game, card: AnyCard, zone: BattlefieldZone) =>
  // what the opponent loses closes the gap as much as what the player gains
  evaluateCommandmentGain(game, card.player, zone, CONFIG.INFLUENCE_LOST) +
  evaluateReserve(card.player, card.player) +
  evaluateReserve(card.player.opponent, card.player);

export const entropicGaze: SpellBlueprint = {
  id: 'entropic-gaze',
  name: 'Entropic Gaze',
  description: dedent /*html*/ `
  Your opponent loses ${CONFIG.INFLUENCE_LOST} influence at target battlefield. Both players <rt-keyword>Reserve</rt-keyword> a card.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/entropic-gaze'),
  sounds: {
    play: 'sfx_neutral_spelljammer_attack_swing'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_teleportorangeorb', animation: 'default' },
        {
          sprite: 'fx_f5_flashreincarnation',
          animation: 'default',
          offset: { x: 0, y: 35 }
        },
        { type: 'light', color: '#ff7d32', duration: 1920 }
      ],
      castAt: chosenBattlefield
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: game => battlefieldTargetRules.canPlay(game),
  getTargets: (game, card) =>
    battlefieldTargetRules.getTargets({
      game,
      card,
      label: 'Select a battlefield',
      canCancel: true,
      aiHints: {
        shouldPick: space =>
          evaluateGaze(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    const { opponent } = card.player;
    const zone = space.position.zone as BattlefieldZone;
    await getBattlefield(opponent, zone).loseScore(CONFIG.INFLUENCE_LOST);
    for (const player of [card.player, opponent]) {
      await player.cardManager.drawIntoReserve(CONFIG.CARDS_RESERVED);
    }
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateGaze(game, card, zone)))
  )
};
