import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { OverwhelmModifier } from '../../../../modifier/modifiers/overwhelm.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  ATTACK_BUFF: 4
};

export const eightGates: SpellBlueprint<MinionCard> = {
  id: 'eightGates',
  name: 'Eight Gates',
  description: dedent /*html*/ `
  Give an ally minion +${CONFIG.ATTACK_BUFF} Attack and <rt-keyword>Overwhelm</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/eight-gates'),
  sounds: {
    play: 'sfx_neutral_chaoselemental_attack_swing'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f2_eightgates_bluelotus',
          animation: 'default',
          offset: { x: 0, y: 45 }
        },
        { type: 'light', color: '#ff003c', duration: 2800 }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  level: 3,
  manaCost: 4,
  manaSupply: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (game, card) => singleAllyMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleAllyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: {
        shouldPick: () => 1
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const target = targets.cards[0];
    if (!target) return;

    await target.modifiers.add(
      new SimpleAttackBuffModifier('eight-gates-atk-buff', game, card, {
        amount: CONFIG.ATTACK_BUFF,
        mixins: [new RemoveOnLeaveBoardModifierMixin(game)]
      })
    );

    await target.modifiers.add(
      new OverwhelmModifier(game, card, {
        mixins: [new RemoveOnLeaveBoardModifierMixin(game)]
      })
    );
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
