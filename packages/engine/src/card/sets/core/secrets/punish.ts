import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { GAME_EVENTS } from '../../../../game/game.events';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import { evaluateDestroy, predictCombat } from '../../../../ai/evaluation';
import { secretSpriteFx } from '../../../sprite-fx';

export const punish = defineSecretBlueprint({
  id: 'punish',
  name: 'Punish',
  description: dedent /*html*/ `
  When an enemy minion destroys an ally minion in combat at this battlefield, destroy it.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/punish'),
  sounds: {
    play: 'sfx_spell_darkfiresacrifice'
  },
  fx: {
    trigger: secretSpriteFx({
      cast: [
        {
          sprite: 'fx_vortexswirl',
          animation: 'default',
          tint: '#c80064',
          flipY: true,
          reverse: true
        },
        { type: 'light', color: '#783cff', duration: 3200 },
        { sprite: 'fx_f4_deathfire_crescendo', animation: 'default', reverse: true }
      ],
      castAt: (_game, _card, event) => event.data.source
    })
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: noTargets,
  async onInit() {},
  trigger: {
    eventName: GAME_EVENTS.CARD_AFTER_DESTROY,
    filter(game, card, event) {
      const { card: destroyed, source: killer } = event.data;
      if (!isMinion(destroyed) || !isMinion(killer)) return false;

      const { attacker, defender } = game.combatSystem;
      if (!attacker || !defender) return false;
      const isCombatKill =
        (killer.equals(attacker) && destroyed.equals(defender)) ||
        (killer.equals(defender) && destroyed.equals(attacker));

      return (
        isCombatKill &&
        destroyed.isAlly(card) &&
        killer.isEnemy(card) &&
        killer.location === card.location &&
        // it is about to die from the same combat
        killer.isAlive
      );
    }
  },
  async onTrigger(game, card, event) {
    await event.data.source.destroy(card);
  },
  // an enemy that would survive killing an ally there
  aiHints: secretPersona((game, card, zone) => {
    const alliesHere = card.player.minions.filter(ally => ally.location === zone);
    return Math.max(
      0,
      ...card.player.enemyMinions
        .filter(
          enemy =>
            enemy.location === zone &&
            alliesHere.some(ally => {
              const { targetDies, attackerDies } = predictCombat(enemy, ally);
              return targetDies && !attackerDies;
            })
        )
        .map(enemy => evaluateDestroy(game, card.player, enemy))
    );
  })
});
