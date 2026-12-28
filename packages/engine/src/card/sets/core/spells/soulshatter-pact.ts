import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  anywhereTargetRules,
  defaultCardArt,
  formatStatsBuff
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import {
  BATTLEFIELD_ZONES,
  evaluateDestroy,
  predictCombat,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  BUFF: { cmd: 0, atk: 2, hp: 0 }
};

/**
 * the enemies that an attack this turn only destroys thanks to the buff: each ready ally attacks once
 */
const evaluateNewKillsAt = (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  const attackers = getMinionsAt(card.player, zone).filter(ally => !ally.isExhausted);
  const values = getMinionsAt(card.player.opponent, zone)
    .filter(enemy => {
      const able = attackers.filter(ally => enemy.canBeAttacked(ally));
      const diesAnyway = able.some(ally => predictCombat(ally, enemy).targetDies);
      // more attack is as good as less hp on the target
      const diesToBuff = able.some(
        ally => predictCombat(ally, enemy, { targetHpBonus: -CONFIG.BUFF.atk }).targetDies
      );
      return diesToBuff && !diesAnyway;
    })
    .map(enemy => evaluateDestroy(game, card.player, enemy))
    .filter(value => value > 0)
    .sort((a, b) => b - a)
    .slice(0, attackers.length);

  return values.reduce((total, value) => total + value, 0);
};

export const soulshatterPact: SpellBlueprint = {
  id: 'soulshatter-pact',
  name: 'Soulshatter Pact',
  description: dedent /*html*/ `
  Give all ally minions ${formatStatsBuff(CONFIG.BUFF)} this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/soulshatter-pact'),
  sounds: {
    play: 'sfx_spell_soulshatterpact'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f4_soulshatterpact', animation: 'default' },
        { type: 'light', color: '#e100ff', duration: 1680 }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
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
    for (const ally of card.player.minions) {
      await ally.modifiers.add(
        new SimpleStatsBuffModifier('soulshatter-pact', game, card, {
          ...CONFIG.BUFF,
          name: 'Soulshatter Pact',
          mixins: [
            new UntilEndOfTurnModifierMixin(game),
            new RemoveOnLeaveBoardModifierMixin(game)
          ]
        })
      );
    }
  },
  aiHints: spellPersona((game, card) =>
    BATTLEFIELD_ZONES.reduce(
      (total, zone) => total + evaluateNewKillsAt(game, card, zone),
      0
    )
  )
};
