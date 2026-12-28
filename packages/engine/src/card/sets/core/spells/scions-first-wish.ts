import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  singleAllyMinionTargetRules,
  formatStatsBuff
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  BUFF: { cmd: 1, atk: 1, hp: 1 }
};

export const scionsFirstWish: SpellBlueprint<MinionCard> = {
  id: 'scionsFirstWish',
  name: "Scion's First Wish",
  description: dedent /*html*/ `
  Give an ally minion ${formatStatsBuff(CONFIG.BUFF)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/scions-first-wish'),
  sounds: {
    play: 'sfx_spell_scionsfirstwish'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f3_scionsfirstwish',
          animation: 'default',
          offset: { x: 0, y: 45 }
        },
        { type: 'light', color: '#ff9600', duration: 1984 },
        { type: 'particles', colors: ['#fff3d6', '#e8d4a3', '#a8946b'] }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleAllyMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleAllyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: {
        shouldPick: () => 1
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.modifiers.add(
      new SimpleStatsBuffModifier('scions-first-wish', game, card, {
        ...CONFIG.BUFF
      })
    );
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
