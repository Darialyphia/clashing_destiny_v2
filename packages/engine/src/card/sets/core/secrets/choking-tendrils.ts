import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { VulnerableModifier } from '../../../../modifier/modifiers/vulnerable.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import { evaluateExhaust, evaluateStatBuff } from '../../../../ai/evaluation';
import { secretSpriteFx } from '../../../sprite-fx';

const CONFIG = {
  VULNERABLE: 1
};

export const chokingTendrils = defineSecretBlueprint({
  id: 'choking-tendrils',
  name: 'Choking Tendrils',
  description: dedent /*html*/ `
  When an enemy minion moves to this battlefield, exhaust it and inflict <rt-keyword>Vulnerable ${CONFIG.VULNERABLE}</rt-keyword> to it.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/choking-tendrils'),
  sounds: {
    play: 'sfx_spell_icepillar'
  },
  fx: {
    trigger: secretSpriteFx({
      applied: [
        { sprite: 'fx_f4_shadownova', animation: 'default', reverse: true },
        { type: 'light', color: '#ff00ff', duration: 1760 }
      ],
      applyTo: (_game, _card, event) => [event.data.card]
    })
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.COMMON,
  manaCost: 2,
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
    eventName: GAME_EVENTS.CARD_AFTER_MOVE,
    filter(game, card, event) {
      return (
        isMinion(event.data.card) &&
        event.data.card.isEnemy(card) &&
        event.data.to.position.zone === card.location
      );
    }
  },
  async onTrigger(game, card, event) {
    const target = event.data.card as MinionCard;

    await target.exhaust();
    await target.modifiers.add(
      new VulnerableModifier(game, card, { amount: CONFIG.VULNERABLE })
    );
  },
  // stops the strongest enemy that could move there
  aiHints: secretPersona((game, card, zone) =>
    Math.max(
      0,
      ...card.player.enemyMinions
        .filter(enemy => enemy.location !== zone)
        .map(
          enemy =>
            evaluateExhaust(game, card.player, enemy) +
            evaluateStatBuff(game, card.player, enemy, { hp: -CONFIG.VULNERABLE })
        )
    )
  )
});
