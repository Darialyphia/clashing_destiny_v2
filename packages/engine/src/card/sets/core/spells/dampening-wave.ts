import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { KEYWORDS } from '../../../card-keywords';
import { battlefieldTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { isWall } from '../../../../modifier/modifiers/wall.modifier';
import {
  BATTLEFIELD_ZONES,
  canStillAct,
  evaluateMinionThreatForAttack,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

const getEnemiesAt = (card: AnyCard, zone: BattlefieldZone) =>
  getMinionsAt(card.player.opponent, zone);

const getAttackersAt = (card: AnyCard, zone: BattlefieldZone) =>
  getMinionsAt(card.player, zone).filter(
    ally =>
      canStillAct(ally) &&
      !isWall(ally) &&
      !ally.keywordManager.keywords.includes(KEYWORDS.STRUCTURE)
  );

// how much better the best attack of each ally there gets
// not evaluated: allies that could move there first, and several of them picking the same target
const evaluateWave = (game: Game, card: AnyCard, zone: BattlefieldZone) =>
  getAttackersAt(card, zone).reduce((total, ally) => {
    const targets = getEnemiesAt(card, zone).filter(enemy => enemy.canBeAttacked(ally));
    const now = targets.map(enemy => evaluateMinionThreatForAttack(game, ally, enemy));
    const withoutRetaliation = targets.map(enemy =>
      evaluateMinionThreatForAttack(game, ally, enemy, { targetAtkBonus: -enemy.atk })
    );
    return total + Math.max(0, ...withoutRetaliation) - Math.max(0, ...now);
  }, 0);

export const dampeningWave: SpellBlueprint = {
  id: 'dampening-wave',
  name: 'Dampening Wave',
  description: dedent /*html*/ `
  Enemies at target battlefield cannot retaliate this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/dampening-wave'),
  sounds: {
    play: 'sfx_spell_drainmorale'
  },
  fx: {
    play: spriteFx({
      applied: [
        { type: 'particles', colors: ['#99ff99', '#00ff00', '#00a600'] },
        {
          sprite: 'fx_cleanse',
          animation: 'ripples',
          offset: { x: 0, y: -22.5 },
          tint: '#00ff7d'
        },
        { sprite: 'fx_cleanse', animation: 'ripples', tint: '#00ff7d' }
      ],
      applyTo: (_game, card, { spaces: [space] }) =>
        space ? getEnemiesAt(card, space.position.zone as BattlefieldZone) : []
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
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
          evaluateWave(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    // not an aura: it follows the minions there now, and spares the ones arriving later
    for (const enemy of getEnemiesAt(card, space.position.zone as BattlefieldZone)) {
      await enemy.modifiers.add(
        new Modifier<MinionCard>('dampening-wave', game, card, {
          name: 'Dampening Wave',
          description: 'I cannot retaliate this turn.',
          icon: 'icons/keyword-cannot',
          isUnique: true,
          mixins: [
            new MinionInterceptorModifierMixin(game, {
              key: 'canRetaliate',
              interceptor: () => false
            }),
            new UntilEndOfTurnModifierMixin(game),
            new RemoveOnLeaveBoardModifierMixin(game)
          ]
        })
      );
    }
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateWave(game, card, zone)))
  )
};
