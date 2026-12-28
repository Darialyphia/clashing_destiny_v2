import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { battlefieldTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { SpellDamage } from '../../../../utils/damage';
import {
  BATTLEFIELD_ZONES,
  evaluateDamage,
  evaluateDestroy,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 1
};

// minions summoned by the deaths could keep it going forever
const MAX_CASTS = 15;

const getMinions = (card: AnyCard, zone: BattlefieldZone) => [
  ...getMinionsAt(card.player.opponent, zone),
  ...getMinionsAt(card.player, zone)
];

/**
 * deals the damage to every minion there, and tells whether any of them died
 */
const burn = async (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  const minions = getMinions(card, zone);
  let hasKilled = false;
  const unsubscribe = game.on(GAME_EVENTS.CARD_AFTER_DESTROY, event => {
    hasKilled ||= minions.some(minion => minion.equals(event.data.card));
  });

  for (const minion of minions) {
    await minion.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));
  }
  unsubscribe();
  return hasKilled;
};

const evaluateCrescendo = (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  const { player } = card;
  const damagePerCast = (minion: MinionCard) =>
    new SpellDamage(CONFIG.DAMAGE, card).getFinalAmount(minion);

  let survivors = getMinions(card, zone);
  let casts = 0;
  let value = 0;
  let hasKilled = true;
  while (hasKilled && casts < MAX_CASTS) {
    casts++;
    const dead = survivors.filter(
      minion => damagePerCast(minion) * casts >= minion.remainingHp
    );
    value += dead.reduce(
      (total, minion) => total + evaluateDestroy(game, player, minion),
      0
    );
    survivors = survivors.filter(minion => !dead.includes(minion));
    hasKilled = dead.length > 0;
  }

  return survivors.reduce(
    (total, minion) =>
      total +
      evaluateDamage(game, player, minion, new SpellDamage(CONFIG.DAMAGE * casts, card)),
    value
  );
};

export const deathfireCrescendo: SpellBlueprint = {
  id: 'deathfire-crescendo',
  name: 'Deathfire Crescendo',
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to all minions at target battlefield. If any die, cast this again.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/deathfire-crescendo'),
  sounds: {
    play: 'sfx_spell_deathfirecrescendo'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_flamesphere', animation: 'default', tint: '#c80064' },
        {
          sprite: 'fx_f2_eightgates_purpleflame',
          animation: 'default',
          offset: { x: -2.5, y: 30 }
        },
        {
          sprite: 'fx_f4_deathfire_crescendo',
          animation: 'default',
          offset: { x: 0, y: -12.5 }
        }
      ],
      castAt: chosenBattlefield
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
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
          evaluateCrescendo(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;
    const zone = space.position.zone as BattlefieldZone;

    for (let casts = 0; casts < MAX_CASTS; casts++) {
      const hasKilled = await burn(game, card, zone);
      if (!hasKilled) return;
    }
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateCrescendo(game, card, zone)))
  )
};
