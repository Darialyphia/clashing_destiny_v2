import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { onEnterTargetTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { evaluateCardsGained, evaluateMinionRecalled } from '../../../../ai/evaluation';
import { pickTarget } from '../../../../ai/targeting';

const CONFIG = {
  CARDS_DRAWN: 2
};

// "an ally minion" never includes Songweaver itself, and the hand of its owner needs room for it
const isRecallable = (card: AnyCard) => (minion: MinionCard) =>
  !minion.equals(card) && minion.owner.cardManager.getRoomInHand(card) > 0;

const recallAlly: MinionTargeting = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(game, card, isRecallable(card)),
  // the drawn cards, and the ally back in hand for the turns to come, for its place on the board
  evaluate: (game, card, target) =>
    evaluateCardsGained(card.player, card.player, CONFIG.CARDS_DRAWN) +
    evaluateMinionRecalled(game, card.player, target)
};

export const songweaver: MinionBlueprint = {
  id: 'songweaver',
  name: 'Songweaver',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> You may <rt-keyword>Recall</rt-keyword> an ally minion to draw ${CONFIG.CARDS_DRAWN} cards.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/songweaver'),
  sounds: {
    play: 'sfx_unit_deploy',
    attack: 'sfx_neutral_songweaver_attack_swing',
    dealDamage: 'sfx_neutral_songweaver_attack_impact',
    takeDamage: 'sfx_neutral_pandora_hit',
    death: 'sfx_neutral_songweaver_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const predicate = isRecallable(card);
          if (!singleAllyMinionTargetRules.canPlay(game, card, predicate)) return;

          const targetResult = await singleAllyMinionTargetRules.getTargets({
            game,
            card,
            canCancel: true,
            label: `Select an ally minion to recall and draw ${CONFIG.CARDS_DRAWN} cards`,
            predicate,
            timeoutFallback: [],
            aiHints: {
              shouldPick: pickTarget(recallAlly)
            }
          });

          if (targetResult.cancelled) return;
          const target = targetResult.result.cards[0];
          if (!target) return;
          await target.addToHand();
          await card.player.cardManager.draw(CONFIG.CARDS_DRAWN);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEnterTargetTrait(recallAlly, { optional: true })
  )
};
