import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { battlefieldTargetRules, defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { AbilityDamage } from '../../../../utils/damage';
import {
  BATTLEFIELD_ZONES,
  evaluateDamage,
  evaluateExhaust,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { stats } from '../../../../ai/ai-score';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

const getReadyAllies = (card: AnyCard, zone: BattlefieldZone) =>
  getMinionsAt(card.player, zone).filter(minion => !minion.isExhausted);

// all known before the first strike: a minion killed by the effects of another one still strikes
const getStrikes = (card: AnyCard, zone: BattlefieldZone) =>
  getReadyAllies(card, zone).flatMap(ally => {
    const target = ally.position?.inFront?.card;
    return ally.atk > 0 && target && isMinion(target)
      ? [{ ally, target, damage: new AbilityDamage(ally.atk) }]
      : [];
  });

const evaluateFrenzy = (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  const strikes = getStrikes(card, zone);
  // exhausted for nothing
  const idle = getReadyAllies(card, zone).filter(
    ally => !strikes.some(strike => strike.ally.equals(ally))
  );
  const wasted = idle.reduce(
    (total, ally) => total + evaluateExhaust(game, card.player, ally),
    0
  );
  // attacking would exhaust the others just as well: they only give up scoring
  return strikes.reduce(
    (total, { ally, target, damage }) =>
      total + evaluateDamage(game, card.player, target, damage) - stats(ally.commandment),
    wasted
  );
};

export const diretideFrenzy: SpellBlueprint = {
  id: 'diretide-frenzy',
  name: 'Diretide Frenzy',
  description: dedent /*html*/ `
  Exhaust your ready minions at target battlefield. Each deals damage equal to its Attack to the enemy in front of it.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/diretide-frenzy'),
  sounds: {
    play: 'sfx_spell_diretidefrenzy'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_slashfrenzy', animation: 'default' },
        {
          sprite: 'fx_animalslash',
          animation: 'default',
          offset: { x: -20, y: 0 },
          tint: '#5af0aa',
          flipX: true,
          flipY: true,
          rotation: 45
        }
      ],
      applyTo: (_game, card, { spaces: [space] }) =>
        space
          ? getStrikes(card, space.position.zone as BattlefieldZone).map(
              ({ target }) => target
            )
          : []
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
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
          evaluateFrenzy(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;
    const zone = space.position.zone as BattlefieldZone;

    const strikes = getStrikes(card, zone);
    for (const ally of getReadyAllies(card, zone)) {
      await ally.exhaust();
    }
    for (const { ally, target, damage } of strikes) {
      await target.takeDamage(ally, damage);
    }
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateFrenzy(game, card, zone)))
  )
};
