import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { GAME_EVENTS } from '../../../../game/game.events';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import { evaluateDamage } from '../../../../ai/evaluation';
import type { MinionCard } from '../../../entities/minion.entity';
import { secretSpriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 3
};

export const cobraStrike = defineSecretBlueprint({
  id: 'cobra-strike',
  name: 'Cobra Strike',
  description: dedent /*html*/ `
  When an enemy minion declares a score at this battlefield, deal ${CONFIG.DAMAGE} damage to it.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/cobra-strike'),
  sounds: {
    play: 'sfx_spell_twinstrike'
  },
  fx: {
    trigger: secretSpriteFx({
      cast: [
        {
          sprite: 'fx_f2_twinstrike_part2',
          animation: 'default',
          offset: { x: 22.5, y: 45 }
        },
        { type: 'light', color: '#ff003c', duration: 1000 },
        { sprite: 'fx_f2_teleport', animation: 'default', offset: { x: 80, y: 10 } },
        { sprite: 'fx_smoke2', animation: 'smokeground', offset: { x: 80, y: -22.5 } }
      ],
      castAt: (_game, _card, event) => event.data.card
    })
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: noTargets,
  async onInit() {},
  trigger: {
    eventName: GAME_EVENTS.BEFORE_SCORE,
    filter(game, card, event) {
      return (
        event.data.card.isEnemy(card) &&
        event.data.card.location === card.location &&
        isMinion(event.data.card)
      );
    }
  },
  async onTrigger(game, card, event) {
    await (event.data.card as MinionCard).takeDamage(
      card,
      new SpellDamage(CONFIG.DAMAGE, card)
    );
  },
  // damages an enemy that could score there
  aiHints: secretPersona((game, card, zone) =>
    Math.max(
      0,
      ...card.player.enemyMinions
        .filter(enemy => enemy.location === zone)
        .map(enemy =>
          evaluateDamage(game, card.player, enemy, new SpellDamage(CONFIG.DAMAGE, card))
        )
    )
  )
});
