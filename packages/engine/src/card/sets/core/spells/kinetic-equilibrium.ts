import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  battlefieldTargetRules,
  defaultCardArt,
  formatStatsBuff
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { SpellDamage } from '../../../../utils/damage';
import {
  BATTLEFIELD_ZONES,
  evaluateAoeDamage,
  evaluateStatBuff,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 2,
  BUFF: { cmd: 0, atk: 2, hp: 0 }
};

const getMinionsHere = (card: AnyCard, zone: BattlefieldZone) => ({
  allies: getMinionsAt(card.player, zone),
  enemies: getMinionsAt(card.player.opponent, zone)
});

const evaluateEquilibrium = (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  const { allies, enemies } = getMinionsHere(card, zone);
  const survivors = allies.filter(
    ally => new SpellDamage(CONFIG.DAMAGE, card).getFinalAmount(ally) < ally.remainingHp
  );

  return (
    evaluateAoeDamage(game, card.player, () => new SpellDamage(CONFIG.DAMAGE, card), [
      ...allies,
      ...enemies
    ]) +
    survivors.reduce(
      (total, ally) => total + evaluateStatBuff(game, card.player, ally, CONFIG.BUFF),
      0
    )
  );
};

export const kineticEquilibrium: SpellBlueprint = {
  id: 'kinetic-equilibrium',
  name: 'Kinetic Equilibrium',
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to all minions at target battlefield, then give your surviving allies here ${formatStatsBuff(CONFIG.BUFF)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/kinetic-equilibrium'),
  sounds: {
    play: 'sfx_spell_kineticequilibrium'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f5_kinectequilibrium',
          animation: 'default',
          offset: { x: 0, y: 180 }
        },
        { type: 'light', color: '#00ff7f', duration: 1680 }
      ],
      castAt: chosenBattlefield
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: game => battlefieldTargetRules.canPlay(game),
  getTargets: (game, card) =>
    battlefieldTargetRules.getTargets({
      game,
      card,
      label: 'Select a battlefield',
      canCancel: true,
      aiHints: {
        shouldPick: space =>
          evaluateEquilibrium(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;
    const zone = space.position.zone as BattlefieldZone;
    // the minions summoned by the ones that die (Eggs...) were not there to survive
    const { allies, enemies } = getMinionsHere(card, zone);

    for (const minion of [...allies, ...enemies]) {
      await minion.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));
    }

    for (const ally of allies) {
      if (!ally.isAlive || ally.location !== zone) continue;
      await ally.modifiers.add(
        new SimpleStatsBuffModifier('kinetic-equilibrium', game, card, {
          ...CONFIG.BUFF,
          name: 'Kinetic Equilibrium',
          mixins: [new RemoveOnLeaveBoardModifierMixin(game)]
        })
      );
    }
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateEquilibrium(game, card, zone)))
  )
};
