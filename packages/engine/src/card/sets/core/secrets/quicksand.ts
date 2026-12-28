import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  isMinion,
  noTargets,
  formatStatsBuff
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { GAME_EVENTS } from '../../../../game/game.events';
import { RootedModifier } from '../../../../modifier/modifiers/rooted.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import { evaluateStatBuff } from '../../../../ai/evaluation';
import { secretSpriteFx } from '../../../sprite-fx';

const CONFIG = {
  DEBUFF: { cmd: -1, atk: -1, hp: 0 }
};

export const quicksand = defineSecretBlueprint({
  id: 'quicksand',
  name: 'Quicksand',
  description: dedent /*html*/ `
  When an enemy minion moves to this battlefield, <rt-keyword>Root</rt-keyword> it and give it ${formatStatsBuff(CONFIG.DEBUFF)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/quicksand'),
  sounds: {
    play: 'sfx_spell_drainmorale'
  },
  fx: {
    trigger: secretSpriteFx({
      cast: [
        { sprite: 'fx_teleportrecall', animation: 'default', reverse: true },
        {
          sprite: 'fx_buff',
          animation: 'default',
          offset: { x: 0, y: -10 },
          reverse: true
        },
        { sprite: 'fx_smoke2', animation: 'smokeground', offset: { x: 0, y: -32.5 } }
      ],
      castAt: (_game, _card, event) => event.data.card
    })
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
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

    await target.modifiers.add(new RootedModifier(game, card));
    await target.modifiers.add(
      new SimpleStatsBuffModifier('quicksand-debuff', game, card, {
        ...CONFIG.DEBUFF,
        mixins: [new RemoveOnLeaveBoardModifierMixin(game)]
      })
    );
  },
  // weakens the strongest enemy that could move there
  aiHints: secretPersona((game, card, zone) =>
    Math.max(
      0,
      ...card.player.enemyMinions
        .filter(enemy => enemy.location !== zone)
        .map(enemy => evaluateStatBuff(game, card.player, enemy, CONFIG.DEBUFF))
    )
  )
});
