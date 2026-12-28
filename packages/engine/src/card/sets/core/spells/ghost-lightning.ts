import dedent from 'dedent';
import type { Game } from '../../../../game/game';
import type { VFXSequence } from '../../../../game/systems/vfx.system';
import type { SpellBlueprint } from '../../../card-blueprint';
import type { AnyCard } from '../../../entities/card.entity';
import { anywhereTargetRules, defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateAoeDamage } from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 1
};

const getVictims = (game: Game, card: AnyCard) =>
  game.boardSystem
    .getAllCardsInPlay()
    .filter(c => isMinion(c) && c.isEnemy(card) && c.isOnBattlefield) as MinionCard[];

const playPlasma = spriteFx({
  cast: [
    {
      sprite: 'fx_redplasma_vertical',
      animation: 'default',
      offset: { x: 7.5, y: 10 },
      rotation: 65
    },
    { type: 'light', color: '#ffffff', duration: 750, radius: 25 },
    {
      sprite: 'fx_redplasma_vertical',
      animation: 'default',
      offset: { x: -7.5, y: -20 },
      rotation: -130
    }
  ],
  applied: [{ sprite: 'fx_redplasma_vertical', animation: 'default' }],
  applyTo: (game, card) => getVictims(game, card)
});

/** The lightning jumps from one minion to the next. */
const getChain = (victims: MinionCard[]): VFXSequence =>
  victims.slice(1).map((victim, index) => [
    {
      type: 'beam',
      from: { card: victims[index]!.id },
      to: { card: victim.id },
      sprite: 'fx_redlightning',
      animation: 'default'
    }
  ]);

export const ghostLightning: SpellBlueprint = {
  id: 'ghostLightning',
  name: 'Ghost Lightning',
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to all enemy minions at a battlefield.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/ghost-lightning'),
  sounds: {
    play: 'sfx_spell_ghostlightning'
  },
  fx: {
    play: (game, card, targets) => [
      ...playPlasma(game, card, targets),
      ...getChain(getVictims(game, card))
    ]
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 1,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({
      game,
      card,
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    }),
  async onInit() {},
  async onPlay(game, card) {
    for (const target of getVictims(game, card)) {
      await target.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));
    }
  },
  aiHints: spellPersona((game, card) =>
    evaluateAoeDamage(
      game,
      card.player,
      () => new SpellDamage(CONFIG.DAMAGE, card),
      card.player.enemyMinions.filter(enemy => enemy.isOnBattlefield)
    )
  )
};
