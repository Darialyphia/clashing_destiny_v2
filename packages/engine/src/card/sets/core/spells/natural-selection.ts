import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { battlefieldTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import {
  BATTLEFIELD_ZONES,
  evaluateDestroy,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { AI_SCORE } from '../../../../ai/ai-score';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

const getMinionsHere = (card: AnyCard, zone: BattlefieldZone) => [
  ...getMinionsAt(card.player, zone),
  ...getMinionsAt(card.player.opponent, zone)
];

// several when they are tied
const getWeakest = (card: AnyCard, zone: BattlefieldZone) => {
  const minions = getMinionsHere(card, zone);
  const lowest = Math.min(...minions.map(minion => minion.atk));
  return minions.filter(minion => minion.atk === lowest);
};

const pickVictim = async (game: Game, card: AnyCard, weakest: MinionCard[]) => {
  if (weakest.length <= 1) return weakest[0];

  const { result } = await game.interaction.selectCardsOnBoard<MinionCard>({
    player: card.player,
    label: 'Select the minion to destroy',
    source: card,
    timeoutFallback: [weakest[0]],
    canCancel: false,
    isElligible: candidate => weakest.some(minion => minion.equals(candidate)),
    canCommit: selected => selected.length === 1,
    isDone: selected => selected.length === 1,
    aiHints: {
      shouldPick: candidate => evaluateDestroy(game, card.player, candidate as MinionCard)
    }
  });
  return result?.[0];
};

// its owner picks among the tied minions
const evaluateSelection = (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  const weakest = getWeakest(card, zone);
  if (!weakest.length) return AI_SCORE.PASS;
  return Math.max(...weakest.map(minion => evaluateDestroy(game, card.player, minion)));
};

export const naturalSelection: SpellBlueprint = {
  id: 'natural-selection',
  name: 'Natural Selection',
  description: dedent /*html*/ `
  Destroy the minion with the lowest Attack at target battlefield.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/natural-selection'),
  sounds: {
    play: 'sfx_spell_naturalselection'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f5_manaburn', animation: 'default', tint: '#afafaf' },
        {
          sprite: 'fx_f5_naturalselection',
          animation: 'default',
          offset: { x: 0, y: 37.5 }
        }
      ],
      castAt: chosenBattlefield
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (game, card) =>
    battlefieldTargetRules.canPlay(
      game,
      ({ space }) =>
        getMinionsHere(card, space.position.zone as BattlefieldZone).length > 0
    ),
  getTargets: (game, card) =>
    battlefieldTargetRules.getTargets({
      game,
      card,
      label: 'Select a battlefield',
      predicate: ({ space }) =>
        getMinionsHere(card, space.position.zone as BattlefieldZone).length > 0,
      canCancel: true,
      aiHints: {
        shouldPick: space =>
          evaluateSelection(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    const weakest = getWeakest(card, space.position.zone as BattlefieldZone);
    const victim = await pickVictim(game, card, weakest);
    await victim?.destroy(card);
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateSelection(game, card, zone)))
  )
};
