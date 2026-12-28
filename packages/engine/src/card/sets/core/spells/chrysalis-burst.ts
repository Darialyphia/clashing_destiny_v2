import dedent from 'dedent';
import type { MinionBlueprint, SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { evaluateEggLaid, layEgg } from '../../../egg-utils';
import { spellPersona } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  EGGS: 3
};

const getHatchlings = (game: Game) =>
  game.cardSystem.getBlueprints(
    (blueprint): blueprint is MinionBlueprint =>
      blueprint.kind === CARD_KINDS.MINION &&
      blueprint.factionId === FACTION_IDS.MAGMAR &&
      blueprint.collectable
  );

const getEmptyBaseSpaces = (card: AnyCard) =>
  card.player.boardSide.base.filter(space => space.isEmpty);

export const chrysalisBurst: SpellBlueprint = {
  id: 'chrysalis-burst',
  name: 'Chrysalis Burst',
  description: dedent /*html*/ `
  Summon ${CONFIG.EGGS} <rt-card>Eggs</rt-card> of random Magmar minions in your base.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/chrysalis-burst'),
  sounds: {
    play: 'sfx_neutral_crossbones_death'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f5_amplification', animation: 'default', offset: { x: 0, y: 90 } },
        {
          sprite: 'fx_roots',
          animation: 'default',
          offset: { x: -50, y: 55 },
          flipX: true
        },
        { sprite: 'fx_roots', animation: 'default', offset: { x: 50, y: 45 } },
        {
          sprite: 'fx_roots',
          animation: 'default',
          offset: { x: 10, y: 0 },
          flipX: true
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.LEGENDARY,
  manaCost: 6,
  manaSupply: 2,
  level: 4,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (_game, card) => getEmptyBaseSpaces(card).length > 0,
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({
      game,
      card,
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    }),
  async onInit() {},
  async onPlay(game, card) {
    const hatchlings = getHatchlings(game);
    for (let i = 0; i < CONFIG.EGGS; i++) {
      const hatchling = hatchlings[game.rngSystem.nextInt(hatchlings.length - 1)];
      await layEgg(game, card, hatchling);
    }
  },
  // the minions are random: each Egg is worth what they are on average
  aiHints: spellPersona((game, card) => {
    const hatchlings = getHatchlings(game);
    const total = hatchlings.reduce(
      (sum, hatchling) => sum + evaluateEggLaid(card.player, card.player, hatchling),
      0
    );
    const eggs = Math.min(CONFIG.EGGS, getEmptyBaseSpaces(card).length);
    return (total / hatchlings.length) * eggs;
  })
};
