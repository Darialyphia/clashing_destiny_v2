import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

export const tutorialLionheartBlessing: SpellBlueprint<MinionCard> = {
  id: 'tutorial-lionheart-blessing',
  name: 'Lionheart Blessing',
  description: dedent /*html*/ `
  Give an ally minion +2 Influence.
  `,
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('spells/lionheart-blessing'),
  sounds: {
    play: 'sfx_spell_lionheartblessing'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f1_lionheartblessing',
          animation: 'default',
          offset: { x: 0, y: 45 }
        },
        { type: 'light', color: '#ffa03c', duration: 2160 }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.TOKEN,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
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
      new SimpleStatsBuffModifier('tutorial-lionheart-blessing', game, card, {
        atk: 0,
        cmd: 2,
        hp: 0
      })
    );
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
