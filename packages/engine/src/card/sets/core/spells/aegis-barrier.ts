import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { ShieldModifier } from '../../../../modifier/modifiers/shield.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

export const aegisBarrier: SpellBlueprint<MinionCard> = {
  id: 'aegisBarrier',
  name: 'Aegis Barrier',
  description: dedent /*html*/ `
  Give an ally minion <rt-keyword>Shield</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/aegis-barrier'),
  sounds: {
    play: 'sfx_spell_forcebarrier'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_defense',
          animation: 'floatingshield',
          offset: { x: -12.5, y: -12.5 }
        },
        { sprite: 'fx_defense', animation: 'forcefield', offset: { x: 0, y: -2.25 } },
        { sprite: 'fx_fairiefire', animation: 'fairiefireblue' }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 2,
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

    await target.modifiers.add(new ShieldModifier(game, card));
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
