import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { chooseOne, type EffectChoice } from '../../../choose-one';
import { defaultCardArt, emptyBoardSpaceTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateWallsAt, summonWall, type WallOptions } from '../../../wall-utils';
import type { BoardSpace } from '../../../../board/board-space.entity';
import type { Game } from '../../../../game/game';
import { AI_SCORE } from '../../../../ai/ai-score';
import { spellPersona } from '../../../../ai/spell-personas';
import { frigidSpines } from '../minions/frigid-spines';
import { frostWell } from '../minions/frost-well';
import { iceBarrier } from '../minions/ice-barrier';
import { spriteFx } from '../../../sprite-fx';

const WALLS: [WallOptions, ...WallOptions[]] = [
  { wall: iceBarrier, affectsMinionInFront: true },
  { wall: frigidSpines },
  { wall: frostWell, affectsMinionInFront: true, preventsScoringInFront: true }
];

const evaluateBestWallAt = (game: Game, card: AnyCard, space: BoardSpace) =>
  Math.max(...WALLS.map(options => evaluateWallsAt(game, card, [space], options)));

export const chromaticCold: SpellBlueprint = {
  id: 'chromatic-cold',
  name: 'Chromatic Cold',
  description: dedent /*html*/ `
  Choose one: summon an <rt-card>Ice Barrier</rt-card>, a <rt-card>Frigid Spines</rt-card> or a <rt-card>Frost Well</rt-card> anywhere.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/chromatic-cold'),
  sounds: {
    play: 'sfx_spell_icepillar'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_crossslash_x',
          animation: 'default',
          offset: { x: 0, y: 12.5 },
          tint: '#c819e6'
        },
        { type: 'light', color: '#3cffff', duration: 1840 },
        { sprite: 'fx_f6_chromaticcold', animation: 'default', offset: { x: 0, y: 35 } }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: game => emptyBoardSpaceTargetRules.canPlay(game),
  getTargets: (game, card) =>
    emptyBoardSpaceTargetRules.getTargets({
      game,
      card,
      label: 'Select a space. A Wall on an enemy space belongs to your opponent.',
      canCancel: true,
      aiHints: { shouldPick: space => evaluateBestWallAt(game, card, space) }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [space] = targets.spaces;
    // it can be taken in response to the spell
    if (!space?.isEmpty) return;

    const toChoice = (options: WallOptions): EffectChoice => ({
      id: options.wall.id,
      label: options.wall.name,
      evaluate: () => evaluateWallsAt(game, card, [space], options),
      apply: async () => {
        await summonWall(card, options.wall, space);
      }
    });
    const [first, ...others] = WALLS;
    await chooseOne({
      game,
      card,
      label: 'Choose a Wall to summon',
      choices: [toChoice(first), ...others.map(toChoice)]
    });
  },
  aiHints: spellPersona((game, card) =>
    Math.max(
      AI_SCORE.PASS,
      ...game.boardSystem.boardSpaces
        .filter(space => space.isEmpty)
        .map(space => evaluateBestWallAt(game, card, space))
    )
  )
};
