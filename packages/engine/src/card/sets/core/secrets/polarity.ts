import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { secretPersona } from '../../../../ai/secret-personas';
import { canStillAct, evaluateStatBuff } from '../../../../ai/evaluation';
import { secretSpriteFx } from '../../../sprite-fx';

// what the minion gains or loses by getting the current stats of the other
// the HP are the remaining ones, so neither can be destroyed by the swap
const getStatsChange = (minion: MinionCard, other: MinionCard) => ({
  cmd: 0,
  atk: other.atk - minion.atk,
  hp: other.remainingHp - minion.remainingHp
});

export const polarity = defineSecretBlueprint({
  id: 'polarity',
  name: 'Polarity',
  description: dedent /*html*/ `
  When an enemy minion declares an attack at this battlefield, swap its Attack and HP with those of the defender.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/polarity'),
  sounds: {
    play: 'sfx_spell_manavortex'
  },
  fx: {
    trigger: secretSpriteFx({
      applied: [
        { sprite: 'fx_swirl', animation: 'swirlloop' },
        { sprite: 'fx_swirl', animation: 'swirlloop', offset: { x: 0, y: -20 } }
      ],
      applyTo: (_game, _card, event) => [event.data.attacker, event.data.target]
    })
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: noTargets,
  async onInit() {},
  trigger: {
    eventName: GAME_EVENTS.AFTER_DECLARE_ATTACK_TARGET,
    filter(game, card, event) {
      const { attacker, target } = event.data;
      return (
        attacker.isEnemy(card) &&
        attacker.location === card.location &&
        // another effect of the attack may already have destroyed one of them
        attacker.isAlive &&
        target.isAlive
      );
    }
  },
  async onTrigger(game, card, event) {
    const { attacker, target } = event.data;
    // both read before anything changes
    const changes = [
      { minion: attacker, stats: getStatsChange(attacker, target) },
      { minion: target, stats: getStatsChange(target, attacker) }
    ];

    for (const { minion, stats } of changes) {
      await minion.modifiers.add(
        new SimpleStatsBuffModifier('polarity', game, card, {
          ...stats,
          name: 'Polarity',
          // each swap has its own amounts
          isUnique: false
        })
      );
    }
  },
  // an ally there takes the stats of a stronger enemy attacking it
  aiHints: secretPersona((game, card, zone) => {
    const { player } = card;
    const attackers = getMinionsAt(player.opponent, zone).filter(canStillAct);
    return Math.max(
      0,
      ...getMinionsAt(player, zone).flatMap(ally =>
        attackers.map(
          enemy =>
            evaluateStatBuff(game, player, ally, getStatsChange(ally, enemy)) +
            evaluateStatBuff(game, player, enemy, getStatsChange(enemy, ally))
        )
      )
    );
  })
});
