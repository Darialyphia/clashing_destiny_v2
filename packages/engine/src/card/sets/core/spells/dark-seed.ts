import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  battlefieldTargetRules,
  defaultCardArt,
  formatStatsBuff
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import {
  BATTLEFIELD_ZONES,
  evaluateDestroy,
  evaluateStatBuff,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DEBUFF: { cmd: -1, atk: -1, hp: -1 }
};

const getEnemiesAt = (card: AnyCard, zone: BattlefieldZone) =>
  getMinionsAt(card.player.opponent, zone);

const evaluateDebuff = (game: Game, card: AnyCard, enemy: MinionCard) => {
  if (enemy.remainingHp + CONFIG.DEBUFF.hp <= 0) {
    return evaluateDestroy(game, card.player, enemy);
  }
  return evaluateStatBuff(
    game,
    card.player,
    enemy,
    {
      // an exhausted minion could not score anyway
      cmd: enemy.isExhausted ? 0 : Math.max(CONFIG.DEBUFF.cmd, -enemy.commandment),
      atk: Math.max(CONFIG.DEBUFF.atk, -enemy.atk),
      hp: CONFIG.DEBUFF.hp
    },
    { thisTurnOnly: true }
  );
};

const evaluateDarkSeed = (game: Game, card: AnyCard, zone: BattlefieldZone) =>
  getEnemiesAt(card, zone).reduce(
    (total, enemy) => total + evaluateDebuff(game, card, enemy),
    0
  );

export const darkSeed: SpellBlueprint = {
  id: 'dark-seed',
  name: 'Dark Seed',
  description: dedent /*html*/ `
  Give enemy minions at target battlefield ${formatStatsBuff(CONFIG.DEBUFF)} this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/dark-seed'),
  sounds: {
    play: 'sfx_spell_darkseed'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_f4_darkseed', animation: 'default', offset: { x: 0, y: 30 } },
        { type: 'light', color: '#ff00ff', duration: 1000 }
      ],
      applyTo: (_game, card, { spaces: [space] }) =>
        space ? getEnemiesAt(card, space.position.zone as BattlefieldZone) : []
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (game, card) =>
    battlefieldTargetRules.canPlay(
      game,
      ({ space }) => getEnemiesAt(card, space.position.zone as BattlefieldZone).length > 0
    ),
  getTargets: (game, card) =>
    battlefieldTargetRules.getTargets({
      game,
      card,
      label: 'Select a battlefield',
      predicate: ({ space }) =>
        getEnemiesAt(card, space.position.zone as BattlefieldZone).length > 0,
      canCancel: true,
      aiHints: {
        shouldPick: space =>
          evaluateDarkSeed(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    for (const enemy of getEnemiesAt(card, space.position.zone as BattlefieldZone)) {
      await enemy.modifiers.add(
        new SimpleStatsBuffModifier('dark-seed', game, card, {
          ...CONFIG.DEBUFF,
          name: 'Dark Seed',
          // a stacked modifier would not destroy a minion brought to 0 hp by another Dark Seed
          isUnique: false,
          mixins: [
            new UntilEndOfTurnModifierMixin(game),
            new RemoveOnLeaveBoardModifierMixin(game)
          ]
        })
      );
    }
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateDarkSeed(game, card, zone)))
  )
};
