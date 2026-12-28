import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { ZealModifier } from '../../../../modifier/modifiers/zeal.modifier';
import { OnAttackModifier } from '../../../../modifier/modifiers/on-attack.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  ZEAL: 2
};

export const lionheartBlessing: SpellBlueprint<MinionCard> = {
  id: 'lionheartBlessing',
  name: 'Lionheart Blessing',
  description: dedent /*html*/ `
  Give an ally minion <rt-keyword>Zeal ${CONFIG.ZEAL}</rt-keyword>: <rt-trigger>On Attack</rt-trigger>: <rt-keyword>Reserve</rt-keyword> a card.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/lionheart-blessing'),
  sounds: {
    play: 'sfx_spell_lionheartblessing'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f1_lionheartblessing',
          animation: 'default',
          offset: { x: 0, y: 45 }
        },
        { type: 'light', color: '#ffa03c', duration: 2160 }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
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
    const [target] = targets.cards;
    if (!target) return;

    await target.modifiers.add(
      new ZealModifier('lionheart-blessing-zeal', game, card, {
        amount: CONFIG.ZEAL,
        zealedModifiers: [
          new OnAttackModifier(game, card, {
            async handler() {
              await card.player.cardManager.drawIntoReserve(1);
            }
          })
        ]
      })
    );
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
