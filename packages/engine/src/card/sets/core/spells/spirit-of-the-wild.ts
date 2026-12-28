import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  anywhereTargetRules,
  defaultCardArt,
  formatStatsBuff
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { evaluateReady, evaluateStatBuff } from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DEBUFF: { cmd: -1, atk: 0, hp: 0 }
};

const evaluateSpirit = (game: Game, card: AnyCard, minion: MinionCard) =>
  evaluateReady(game, card.player, minion) +
  evaluateStatBuff(
    game,
    card.player,
    minion,
    // it cannot go below 0
    { cmd: Math.max(CONFIG.DEBUFF.cmd, -minion.commandment) },
    { thisTurnOnly: true }
  );

export const spiritOfTheWild: SpellBlueprint = {
  id: 'spirit-of-the-wild',
  name: 'Spirit of the Wild',
  description: dedent /*html*/ `
  Ready all ally minions and give them ${formatStatsBuff(CONFIG.DEBUFF)} this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/spirit-of-the-wild'),
  sounds: {
    play: 'sfx_spell_tranquility'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f6_spiritofthewild',
          animation: 'default',
          offset: { x: 0, y: 10 }
        },
        { type: 'light', color: '#3cffff', duration: 2320 }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 6,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (_game, card) => card.player.minions.length > 0,
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({
      game,
      card,
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    }),
  async onInit() {},
  async onPlay(game, card) {
    for (const minion of card.player.minions) {
      await minion.wakeUp();
      await minion.modifiers.add(
        new SimpleStatsBuffModifier<MinionCard>('spirit-of-the-wild', game, card, {
          ...CONFIG.DEBUFF,
          name: 'Spirit of the Wild',
          mixins: [new UntilEndOfTurnModifierMixin(game)]
        })
      );
    }
  },
  aiHints: spellPersona((game, card) =>
    card.player.minions.reduce(
      (total, minion) => total + evaluateSpirit(game, card, minion),
      0
    )
  )
};
