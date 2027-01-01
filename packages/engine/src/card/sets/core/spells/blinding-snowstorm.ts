import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { battlefieldTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { BoardSpace } from '../../../../board/board-space.entity';
import type { Game } from '../../../../game/game';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import {
  BATTLEFIELD_ZONES,
  evaluateExhaust,
  evaluateStun,
  isStunned,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

const getAllMinionsAt = (card: AnyCard, zone: string) =>
  [card.player, card.player.opponent].flatMap(player =>
    getMinionsAt(player, zone as BattlefieldZone)
  );

const isTarget =
  (card: AnyCard) =>
  ({ space }: { space: BoardSpace }) =>
    getAllMinionsAt(card, space.position.zone).length > 0;

// affects allies too: those count against it
const evaluateSnowstorm = (game: Game, card: AnyCard, zone: string) =>
  getAllMinionsAt(card, zone).reduce(
    (total, minion) =>
      total +
      (isStunned(minion) ? evaluateExhaust : evaluateStun)(game, card.player, minion),
    0
  );

export const blindingSnowstorm: SpellBlueprint = {
  id: 'blinding-snowstorm',
  name: 'Blinding Snowstorm',
  description: dedent /*html*/ `
  <rt-keyword>Stun</rt-keyword> all minions at a battlefield. Exhaust those that were already <rt-keyword>Stunned</rt-keyword> instead.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/blinding-snowstorm'),
  sounds: {
    play: 'sfx_spell_kineticequilibrium'
  },
  fx: {
    play: spriteFx({
      cast: [{ type: 'light', color: '#3cffff', duration: 1000 }],
      applied: [
        { sprite: 'fx_bluewatersplash', animation: 'default' },
        { sprite: 'f6_flashfreeze', animation: 'appear' }
      ],
      applyTo: (_game, card, { spaces }) =>
        spaces[0] ? getAllMinionsAt(card, spaces[0].position.zone) : []
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 4,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (game, card) => battlefieldTargetRules.canPlay(game, isTarget(card)),
  getTargets: (game, card) =>
    battlefieldTargetRules.getTargets({
      game,
      card,
      label: 'Select a battlefield',
      predicate: isTarget(card),
      canCancel: true,
      aiHints: {
        shouldPick: space => evaluateSnowstorm(game, card, space.position.zone)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    for (const minion of getAllMinionsAt(card, space.position.zone)) {
      if (isStunned(minion)) {
        await minion.exhaust();
      } else {
        await minion.modifiers.add(new StunnedModifier(game, card));
      }
    }
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateSnowstorm(game, card, zone)))
  )
};
