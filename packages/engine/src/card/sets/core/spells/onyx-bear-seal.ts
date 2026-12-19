import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { panddo } from '../minions/panddo';
import { LoyaltyModifier } from '../../../../modifier/modifiers/loyalty.modifier';

const CONFIG = {
  LOYALTY: 1
};

export const onyxBearSeal: SpellBlueprint<MinionCard> = {
  id: 'onyxBearSeal',
  name: 'Onyx Bear Seal',
  description: dedent /*html*/ `
  <rt-keyword>Loyalty ${CONFIG.LOYALTY}</rt-keyword>.
  Transform an enemy minion into a <rt-card>Panddo</rt-card>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/onyx-bear-seal'),
  sounds: {
    play: 'sfx_spell_onyxbearseal'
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
  canPlay: (game, card) => singleEnemyMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: {
        shouldPick: () => 1
      }
    }),
  async onInit(game, card) {
    await card.modifiers.add(new LoyaltyModifier(game, card, { amount: CONFIG.LOYALTY }));
  },
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    const space = target.player.boardSide.allSpaces.find(space =>
      space.card?.equals(target)
    );
    if (!space) return;

    // removing from the current location and not putting it anywhere basically removes it from the game
    await target.removeFromCurrentLocation();

    const token = await target.player.generateCard<MinionCard>(
      panddo.id,
      card.isFoil,
      card.foilEffectId
    );
    await token.playImmediatelyAt(space, { shouldExhaust: false });
    if (target.isExhausted) {
      await token.exhaust();
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
