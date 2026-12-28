import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { battlefieldTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import {
  BATTLEFIELD_ZONES,
  evaluateCommandmentGain,
  getBattlefield,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

const CONFIG = {
  INFLUENCE_STOLEN: 1
};

// what the opponent loses closes the gap as much as what the player gains
const evaluateSteal = (game: Game, card: AnyCard, zone: BattlefieldZone) =>
  evaluateCommandmentGain(game, card.player, zone, CONFIG.INFLUENCE_STOLEN * 2);

export const voidPulse: SpellBlueprint = {
  id: 'void-pulse',
  name: 'Void Pulse',
  description: dedent /*html*/ `
  Steal ${CONFIG.INFLUENCE_STOLEN} influence at target battlefield.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/void-pulse'),
  sounds: {
    play: 'sfx_spell_voidpulse02'
  },
  fx: {
    play: spriteFx({
      cast: [{ type: 'light', color: '#e100ff', duration: 1000 }],
      applied: [
        { sprite: 'fx_f4_voidpulse', animation: 'default' },
        { type: 'light', color: '#e100ff', duration: 2240 }
      ],
      applyTo: (...args) => [chosenBattlefield(...args)]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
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
          evaluateSteal(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    const battlefield = getBattlefield(
      card.player,
      space.position.zone as BattlefieldZone
    );
    await battlefield.opponentBattlefield.loseScore(CONFIG.INFLUENCE_STOLEN);
    await battlefield.gainScore(CONFIG.INFLUENCE_STOLEN);
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateSteal(game, card, zone)))
  )
};
