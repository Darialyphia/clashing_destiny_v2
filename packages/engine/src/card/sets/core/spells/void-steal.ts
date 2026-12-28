import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import type { BoardSpace } from '../../../../board/board-space.entity';
import { battlefieldTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { SimpleCommandmentBuffModifier } from '../../../../modifier/modifiers/simple-commandment-modifier';
import {
  BATTLEFIELD_ZONES,
  canStillAct,
  evaluateCommandmentGain,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getEnemyInFront, getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  INFLUENCE_STOLEN: 1
};

type Theft = { ally: MinionCard; enemy: MinionCard; amount: number };

// what each ally there would take from the enemy in front of it: no more than it has
const getThefts = (card: AnyCard, zone: BattlefieldZone): Theft[] =>
  getMinionsAt(card.player, zone).flatMap(ally => {
    const enemy = ally.position && getEnemyInFront(ally, ally.position);
    const amount = Math.min(CONFIG.INFLUENCE_STOLEN, enemy?.commandment ?? 0);
    return enemy && amount > 0 ? [{ ally, enemy, amount }] : [];
  });

const isTarget =
  (card: AnyCard) =>
  ({ space }: { space: BoardSpace }) =>
    getThefts(card, space.position.zone as BattlefieldZone).length > 0;

// it only matters for the minions that can still score this turn
const evaluateThefts = (game: Game, card: AnyCard, zone: BattlefieldZone) =>
  evaluateCommandmentGain(
    game,
    card.player,
    zone,
    getThefts(card, zone).reduce(
      (total, { ally, enemy, amount }) =>
        total + amount * [ally, enemy].filter(canStillAct).length,
      0
    )
  );

const changeInfluence = (game: Game, card: AnyCard, minion: MinionCard, amount: number) =>
  minion.modifiers.add(
    new SimpleCommandmentBuffModifier('void-steal', game, card, {
      amount,
      name: 'Void Steal',
      isUnique: false,
      mixins: [
        new UntilEndOfTurnModifierMixin(game),
        new RemoveOnLeaveBoardModifierMixin(game)
      ]
    })
  );

export const voidSteal: SpellBlueprint = {
  id: 'void-steal',
  name: 'Void Steal',
  description: dedent /*html*/ `
  Ally minions at target battlefield steal ${CONFIG.INFLUENCE_STOLEN} influence from the minion in front of them until the end of the turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/voidsteal'),
  sounds: {
    play: 'sfx_spell_voidpulse02'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          type: 'distortion',
          shape: 'vortex',
          radius: 50,
          duration: 1000,
          color: '#ff64ff'
        }
      ],
      applied: [{ sprite: 'fx_f4_voidpulse', animation: 'default', reverse: true }],
      applyTo: (_game, card, { spaces: [space] }) =>
        space
          ? getThefts(card, space.position.zone as BattlefieldZone).flatMap(
              ({ enemy, ally }) => [enemy, ally]
            )
          : []
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (game, card) => battlefieldTargetRules.canPlay(game, isTarget(card)),
  getTargets: (game, card) =>
    battlefieldTargetRules.getTargets({
      game,
      card,
      label: 'Select a battlefield',
      predicate: isTarget(card),
      canCancel: true,
      aiHints: {
        shouldPick: space =>
          evaluateThefts(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    for (const theft of getThefts(card, space.position.zone as BattlefieldZone)) {
      await changeInfluence(game, card, theft.enemy, -theft.amount);
      await changeInfluence(game, card, theft.ally, theft.amount);
    }
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateThefts(game, card, zone)))
  )
};
