import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { Modifier } from '../../../../modifier/modifier.entity';
import { CardInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { FACTION_IDS } from '../../../factions/factions';
import type { AnyCard } from '../../../entities/card.entity';
import { LoyaltyModifier } from '../../../../modifier/modifiers/loyalty.modifier';

const CONFIG = {
  LOYALTY: 1,
  INFLUENCE_LOST: 1
};

const getFreeAllySpace = (card: AnyCard, minion: MinionCard) => {
  const battlefield = minion.battlefield;
  if (!battlefield) return null;

  return (
    card.player.boardSide.allSpaces.find(
      space => space.position.zone === battlefield.zone && space.isEmpty
    ) ?? null
  );
};

const isValidTarget = (card: AnyCard) => (minion: MinionCard) =>
  minion.isOnBattlefield && !!getFreeAllySpace(card, minion);

export const dominateWill: SpellBlueprint<MinionCard> = {
  id: 'dominateWill',
  name: 'Dominate Will',
  description: dedent /*html*/ `
  <rt-keyword>Loyalty ${CONFIG.LOYALTY}</rt-keyword>.
  Take control of an enemy minion at a battlefield and place it on your side of the same battlefield. You lose ${CONFIG.INFLUENCE_LOST} influence here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/dominate-will'),
  sounds: {
    play: 'sfx_spell_voidpulse'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 7,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) =>
    singleEnemyMinionTargetRules.canPlay(game, card, isValidTarget(card)),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isValidTarget(card)
      ),
      predicate: isValidTarget(card),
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

    const destination = getFreeAllySpace(card, target);
    if (!destination) return;
    const allyBattlefield = target.battlefield?.opponentBattlefield;

    // Removing the card from the board clears its player interceptor,
    // so control naturally ends whenever it leaves the board later on.
    target.removeFromCurrentLocation();
    await target.modifiers.add(
      new Modifier<MinionCard>('dominate-will-control', game, card, {
        mixins: [
          new CardInterceptorModifierMixin(game, {
            key: 'player',
            interceptor: () => card.player
          })
        ]
      })
    );
    destination.placeCard(target);

    if (allyBattlefield) {
      await allyBattlefield.loseScore(CONFIG.INFLUENCE_LOST);
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
