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
import { stats } from '../../../../ai/ai-score';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

// how much the opponent leads by: negative when the player does
const getOpponentLead = (card: AnyCard, zone: BattlefieldZone) => {
  const battlefield = getBattlefield(card.player, zone);
  return battlefield.opponentCommandmentScore - battlefield.commandmentScore;
};

const evaluateRebuke = (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  const lead = getOpponentLead(card, zone);
  return lead > 0 ? evaluateCommandmentGain(game, card.player, zone, lead) : stats(lead);
};

export const homeostaticRebuke: SpellBlueprint = {
  id: 'homeostatic-rebuke',
  name: 'Homeostatic Rebuke',
  description: dedent /*html*/ `
  The player with the most influence at target battlefield loses influence until both players have the same amount.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/homeostatic-rebuke'),
  sounds: {
    play: 'sfx_spell_entropicdecay'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_beamfire',
          animation: 'default',
          offset: { x: 0, y: 125 },
          tint: '#ff7d00'
        },
        { type: 'light', color: '#ff7d00', duration: 2480 },
        {
          sprite: 'fx_f5_kinectequilibrium',
          animation: 'default',
          offset: { x: 2.5, y: 175 }
        }
      ],
      applied: [
        { sprite: 'fx_fairiefire', animation: 'fairiefirered' },
        { sprite: 'fx_impact', animation: 'impactorangebig', rotation: 90 }
      ],
      castAt: chosenBattlefield,
      applyTo: (...args) => [chosenBattlefield(...args)]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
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
          evaluateRebuke(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    const zone = space.position.zone as BattlefieldZone;
    const lead = getOpponentLead(card, zone);
    if (lead === 0) return;

    const leader = lead > 0 ? card.player.opponent : card.player;
    await getBattlefield(leader, zone).loseScore(Math.abs(lead));
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateRebuke(game, card, zone)))
  )
};
