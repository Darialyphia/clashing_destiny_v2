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
  evaluateCommandmentLoss,
  getBattlefield,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

const CONFIG = {
  MAX_INFLUENCE: 2
};

const getOtherZone = (zone: BattlefieldZone) =>
  BATTLEFIELD_ZONES.find(other => other !== zone)!;

const getInfluenceMoved = (card: AnyCard, zone: BattlefieldZone) =>
  Math.max(
    0,
    Math.min(CONFIG.MAX_INFLUENCE, getBattlefield(card.player, zone).commandmentScore)
  );

const evaluateMagnetize = (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  const amount = getInfluenceMoved(card, zone);
  return (
    evaluateCommandmentGain(game, card.player, getOtherZone(zone), amount) +
    evaluateCommandmentLoss(game, card.player, zone, amount)
  );
};

export const magnetize: SpellBlueprint = {
  id: 'magnetize',
  name: 'Magnetize',
  description: dedent /*html*/ `
  Move up to ${CONFIG.MAX_INFLUENCE} of your influence from target battlefield to the other one.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/magnetize'),
  sounds: {
    play: 'sfx_spell_naturalselection'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_bladestorm', animation: 'default' },
        {
          sprite: 'fx_martyrdom',
          animation: 'default',
          offset: { x: 0, y: 12.5 },
          additive: true
        },
        { sprite: 'fx_buff', animation: 'default' }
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
    BATTLEFIELD_ZONES.some(zone => getInfluenceMoved(card, zone) > 0),
  getTargets: (game, card) => {
    const hasInfluence = (zone: BattlefieldZone) => getInfluenceMoved(card, zone) > 0;

    return battlefieldTargetRules.getTargets({
      game,
      card,
      label: 'Select the battlefield to take your influence from',
      canCancel: true,
      predicate: ({ space }) => hasInfluence(space.position.zone as BattlefieldZone),
      aiHints: {
        shouldPick: space =>
          evaluateMagnetize(game, card, space.position.zone as BattlefieldZone)
      }
    });
  },
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    const zone = space.position.zone as BattlefieldZone;
    const amount = getInfluenceMoved(card, zone);
    await getBattlefield(card.player, zone).loseScore(amount);
    await getBattlefield(card.player, getOtherZone(zone)).gainScore(amount);
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateMagnetize(game, card, zone)))
  )
};
