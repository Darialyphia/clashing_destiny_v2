import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  isMinion,
  singleEnemyMinionTargetRules,
  singleEnemyTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { SpellDamage } from '../../../../utils/damage';
import { ZealModifier } from '../../../../modifier/modifiers/zeal.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 1,
  ZEAL_DAMAGE: 2
};

export const trueStrike: SpellBlueprint<MinionCard> = {
  id: 'trueStrike',
  name: 'True Strike',
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to an enemy minion. If you have a minion with <rt-keyword>Zeal</rt-keyword> enabled, this deals ${CONFIG.ZEAL_DAMAGE} damage instead.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/true-strike'),
  sounds: {
    play: 'sfx_spell_truestrike'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_f1_truestrike', animation: 'default', offset: { x: 0, y: 30 } },
        { sprite: 'fx_energyhaloground', animation: 'default', offset: { x: 0, y: -30 } }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) =>
    singleEnemyMinionTargetRules.canPlay(game, card, minion => minion.isEnemy(card)),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleEnemyTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      predicate: minion => minion.isEnemy(card),
      aiHints: {
        shouldPick: () => 1
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;
    const damageToDeal = card.player.boardSide
      .getAllCardsInPlay()
      .filter(isMinion)
      .some(minion => {
        const zealMods = minion.modifiers.list.filter(mod => mod instanceof ZealModifier);
        if (!zealMods.length) return false;
        return zealMods.some(mod => mod.isEnabled);
      })
      ? CONFIG.ZEAL_DAMAGE
      : CONFIG.DAMAGE;
    await target.takeDamage(card, new SpellDamage(damageToDeal, card));
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
