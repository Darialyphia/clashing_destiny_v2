import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { VigilantModifier } from '../../../../modifier/modifiers/vigilant.modifier';
import { FACTION_IDS } from '../../../factions/factions';

export const steadfastVigil: SpellBlueprint<MinionCard> = {
  id: 'steadfastVigil',
  name: 'Steadfast Vigil',
  description: dedent /*html*/ `
  Give an ally minion +0/+0/+2 and <rt-keyword>Vigilant</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/steadfast-vigil'),
  sounds: {
    play: 'sfx_spell_truestrike'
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
        atk: 0,
        cmd: 0,
        hp: 2
      })
    );

    await target.modifiers.add(new VigilantModifier(game, card));
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
