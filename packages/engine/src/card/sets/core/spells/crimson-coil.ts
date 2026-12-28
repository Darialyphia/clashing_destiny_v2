import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { CardAfterMoveEvent } from '../../../card.events';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { GAME_EVENTS } from '../../../../game/game.events';
import { SpellDamage } from '../../../../utils/damage';
import { evaluateDamage } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 1,
  DAMAGE_PER_MOVE: 1
};

const getAllyMovesThisTurn = (card: AnyCard) => {
  const events = card.player.eventTracker.eventsThisGameTurn;
  // the end of turn effects of the previous turn are tracked with this one
  const turnStart = events.findLastIndex(
    event => event.data.eventName === GAME_EVENTS.TURN_START
  );
  return events
    .slice(turnStart + 1)
    .filter(
      event =>
        event.data.eventName === GAME_EVENTS.CARD_AFTER_MOVE &&
        (event.data.event as CardAfterMoveEvent).data.to.player.equals(card.player)
    ).length;
};

const getDamage = (card: AnyCard) =>
  CONFIG.DAMAGE + CONFIG.DAMAGE_PER_MOVE * getAllyMovesThisTurn(card);

const isTarget = (minion: MinionCard) => minion.isOnBattlefield;

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, new SpellDamage(getDamage(card), card))
};

const getDescription = (total = '') => dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage${total} to an enemy minion at a battlefield, plus ${CONFIG.DAMAGE_PER_MOVE} for each time an ally minion moved this turn.
  `;

export const crimsonCoil: SpellBlueprint<MinionCard> = {
  id: 'crimson-coil',
  name: 'Crimson Coil',
  description: getDescription(),
  dynamicDescription: (_game, card) => getDescription(` (${getDamage(card)} now)`),
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/crimson-coil'),
  sounds: {
    play: 'sfx_neutral_windstopper_attack_impact'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_firetornado', animation: 'default' },
        { type: 'light', color: '#ff003c', duration: 750 },
        {
          sprite: 'fx_smoke',
          animation: 'explosiondarkplume',
          offset: { x: 0, y: -35 },
          rotation: 15
        },
        {
          sprite: 'fx_impactred',
          animation: 'impactredmedium',
          offset: { x: 0, y: -30 },
          rotation: 90
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleEnemyMinionTargetRules.canPlay(game, card, isTarget),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      predicate: isTarget,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isTarget
      ),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.takeDamage(card, new SpellDamage(getDamage(card), card));
  },
  aiHints: targetedSpellPersona(targeting)
};
