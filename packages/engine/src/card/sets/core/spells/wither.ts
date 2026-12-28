import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { EphemeralModifier } from '../../../../modifier/modifiers/ephemeral.modifier';
import { defaultCardArt, singleMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

export const wither: SpellBlueprint<MinionCard> = {
  id: 'wither',
  name: 'Wither',
  description: dedent /*html*/ `
  Give a minion <rt-keyword>Ephemeral</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/wither'),
  sounds: {
    play: 'sfx_f6_icebeetle_death'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_ringswirl', animation: 'default', offset: { x: 0, y: 12.5 } },
        { type: 'light', color: '#ff9600', duration: 3200 },
        { sprite: 'fx_teleportrecall', animation: 'default', reverse: true }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) =>
    singleMinionTargetRules.canPlay(game, card, minion => minion.isOnBattlefield),
  getTargets: (game, card) =>
    singleMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      predicate: minion => minion.isOnBattlefield,
      aiHints: {
        shouldPick: () => 1
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.modifiers.add(new EphemeralModifier(game, target));
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
