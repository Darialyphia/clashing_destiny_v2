import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import type { Player } from '../../../../player/player.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import { evaluateDamage, evaluateManaGained } from '../../../../ai/evaluation';
import { secretSpriteFx } from '../../../sprite-fx';

const CONFIG = {
  MAX_MANA_LOST: 2
};

const getManaLost = (opponent: Player) => Math.min(CONFIG.MAX_MANA_LOST, opponent.mana);

export const manaBurn = defineSecretBlueprint({
  id: 'mana-burn',
  name: 'Mana Burn',
  description: dedent /*html*/ `
  When an enemy minion scores at this battlefield, your opponent loses up to ${CONFIG.MAX_MANA_LOST} mana. Deal that much damage to that minion.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/mana-burn'),
  sounds: {
    play: 'sfx_spell_manaburn'
  },
  fx: {
    trigger: secretSpriteFx({
      cast: [
        { sprite: 'fx_f5_manaburn', animation: 'default', offset: { x: 0, y: 15 } },
        { type: 'light', color: '#00ff7f', duration: 1920 }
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
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: noTargets,
  async onInit() {},
  trigger: {
    eventName: GAME_EVENTS.AFTER_SCORE,
    filter(game, card, event) {
      return (
        isMinion(event.data.card) &&
        event.data.card.isEnemy(card) &&
        event.data.card.location === card.location &&
        // not wasted on an opponent who has already spent everything
        getManaLost(card.player.opponent) > 0
      );
    }
  },
  async onTrigger(game, card, event) {
    const { opponent } = card.player;
    const manaLost = getManaLost(opponent);

    await opponent.manaManager.spend(manaLost);
    await (event.data.card as MinionCard).takeDamage(
      card,
      new SpellDamage(manaLost, card)
    );
  },
  // an enemy that could score there while its owner still has mana
  aiHints: secretPersona((game, card, zone) => {
    const { opponent, enemyMinions } = card.player;
    const manaLost = getManaLost(opponent);
    if (manaLost === 0) return 0;

    return Math.max(
      0,
      ...enemyMinions
        .filter(enemy => enemy.location === zone)
        .map(
          enemy =>
            evaluateManaGained(opponent, card.player, -manaLost) +
            evaluateDamage(game, card.player, enemy, new SpellDamage(manaLost, card))
        )
    );
  })
});
