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
import { EphemeralModifier } from '../../../../modifier/modifiers/ephemeral.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { windDervish } from '../minions/wind-dervish';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  BUFF: { cmd: 0, atk: 2, hp: 2 }
};

export const scionsSecondWish: SpellBlueprint<MinionCard> = {
  id: 'scionsSecondWish',
  name: "Scion's Second Wish",
  description: dedent /*html*/ `
  Give an ally minion ${formatStatsBuff(CONFIG.BUFF)}. If it is a <rt-card>Wind Dervish</rt-card>, remove <rt-keyword>Ephemeral</rt-keyword> from it.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/scions-second-wish'),
  sounds: {
    play: 'sfx_spell_scionsfirstwish'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f3_scionssecondwish',
          animation: 'default',
          offset: { x: 0, y: 45 }
        },
        { type: 'light', color: '#ff9600', duration: 2480 },
        {
          sprite: 'fx_cleanse',
          animation: 'ripples',
          offset: { x: 0, y: -22.5 },
          flipX: true,
          behind: true
        },
        { sprite: 'fx_swirl', animation: 'swirlloop', offset: { x: 0, y: -6.25 } }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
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
      new SimpleStatsBuffModifier('scions-second-wish', game, card, {
        ...CONFIG.BUFF
      })
    );

    if (target.blueprintId === windDervish.id) {
      await target.modifiers.remove(EphemeralModifier);
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
