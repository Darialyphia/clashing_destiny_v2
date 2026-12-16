import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateAoeDamage, evaluateDamage } from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';

const CONFIG = {
  DAMAGE: 1
};

export const ghostLightning: SpellBlueprint = {
  id: 'ghostLightning',
  name: 'Ghost Lightning',
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to all enemy minions on each battlefield.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/ghost-lightning'),
  sounds: {
    play: 'sfx_spell_ghostlightning'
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
    const targets = game.boardSystem
      .getAllCardsInPlay()
      .filter(c => isMinion(c) && c.isEnemy(card) && c.isOnBattlefield) as MinionCard[];

    for (const target of targets) {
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
