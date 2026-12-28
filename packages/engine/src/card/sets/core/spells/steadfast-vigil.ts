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
import { VigilantModifier } from '../../../../modifier/modifiers/vigilant.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  BUFF: { cmd: 0, atk: 0, hp: 2 }
};

export const steadfastVigil: SpellBlueprint<MinionCard> = {
  id: 'steadfastVigil',
  name: 'Steadfast Vigil',
  description: dedent /*html*/ `
  Give an ally minion ${formatStatsBuff(CONFIG.BUFF)} and <rt-keyword>Vigilant</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/steadfast-vigil'),
  sounds: {
    play: 'sfx_spell_truestrike'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_f1_hallowedground', animation: 'default' },
        { type: 'light', color: '#7dd7ff', duration: 1250 },
        { sprite: 'fx_swirl', animation: 'swirlloop', offset: { x: 0, y: 7.5 } },
        { sprite: 'fx_f1_truestrike', animation: 'default' }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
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
      new SimpleStatsBuffModifier('steadfast-vigil', game, card, {
        ...CONFIG.BUFF
      })
    );

    await target.modifiers.add(new VigilantModifier(game, card));
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
