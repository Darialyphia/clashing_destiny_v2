import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { transformMinion } from '../../../transform-utils';
import { panddo } from '../minions/panddo';
import { LoyaltyModifier } from '../../../../modifier/modifiers/loyalty.modifier';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  LOYALTY: 1
};

export const onyxBearSeal: SpellBlueprint<MinionCard> = {
  id: 'onyxBearSeal',
  name: 'Onyx Bear Seal',
  description: dedent /*html*/ `
  <rt-keyword>Loyalty ${CONFIG.LOYALTY}</rt-keyword>.
  Transform an enemy minion at a battlefield into a <rt-card>Panddo</rt-card>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/onyx-bear-seal'),
  sounds: {
    play: 'sfx_spell_onyxbearseal'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_redplasma_vertical', animation: 'default' },
        { sprite: 'fx_f2_onyxbearseal', animation: 'default', offset: { x: 0, y: 50 } },
        { sprite: 'fx_explosionyellowelectrical', animation: 'default' },
        { sprite: 'fx_smoke2', animation: 'smokeground', offset: { x: 0, y: -22.5 } }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) =>
    singleEnemyMinionTargetRules.canPlay(game, card, minion => minion.isOnBattlefield),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        minion => minion.isOnBattlefield
      ),
      canCancel: true,
      aiHints: {
        shouldPick: () => 1
      }
    }),
  async onInit(game, card) {
    await card.modifiers.add(new LoyaltyModifier(game, card, { amount: CONFIG.LOYALTY }));
  },
  async onPlay(_game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await transformMinion(card, target, panddo);
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
