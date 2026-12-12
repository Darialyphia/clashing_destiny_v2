import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  emptyBoardSpaceTargetRules,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { windDervish } from './wind-dervish';
import type { MinionCard } from '../../../entities/minion.entity';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { LoyaltyModifier } from '../../../../modifier/modifiers/loyalty.modifier';

export const zirixStarstrider: MinionBlueprint = {
  id: 'zirix-starstrider',
  name: 'Zirix Starstrider',
  description: dedent /*html*/ `
  <rt-keyword>Loyalty 1</rt-keyword>.
  <rt-trigger>On Enter</rt-trigger> Summon a Wind Dervish in your base.
  <rt-trigger>On Move</rt-trigger> Move up to 2 <rt-card>Wind Dervish</rt-card> here and ready them. 
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/zirix-starstrider'),
  sounds: {
    play: 'sfx_spell_ghostlightning',
    attack: 'sfx_f3_general_attack_swing',
    dealDamage: 'sfx_f3_general_attack_impact',
    takeDamage: 'sfx_f3_general_hit',
    death: 'sfx_neutral_swornavenger_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 6,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 6,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new LoyaltyModifier(game, card, { amount: 1 }));
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const hasRoom = emptyBoardSpaceTargetRules.canPlay(
            game,
            space => space.isInBase && space.player.equals(card.player)
          );
          if (!hasRoom) return;

          const destination = emptyBoardSpaceTargetRules.defaultTimeoutFallback(
            game,
            space => space.isInBase && space.player.equals(card.player)
          );
          if (destination.length === 0) return;

          const dervish = await card.player.generateCard<MinionCard>(
            windDervish.id,
            card.isFoil,
            card.foilEffectId
          );
          await dervish.playImmediatelyAt(destination[0], { shouldExhaust: false });
        }
      })
    );

    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        async handler() {
          const isValidDervish = (minion: MinionCard) =>
            minion.blueprintId === windDervish.id && minion.location !== card.location;

          const moveDervish = async () => {
            const hasTarget = singleAllyMinionTargetRules.canPlay(
              game,
              card,
              isValidDervish
            );
            if (!hasTarget) return true;

            const hasRoom = emptyBoardSpaceTargetRules.canPlay(
              game,
              space =>
                space.player.equals(card.player) && space.position.zone === card.location
            );
            if (!hasRoom) return true;

            const targetResult = await singleAllyMinionTargetRules.getTargets({
              game,
              card,
              predicate: isValidDervish,
              label: 'Select a Wind Dervish to move',
              canCancel: true,
              timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(
                game,
                card
              ),
              aiHints: { shouldPick: () => 1 }
            });

            if (targetResult.cancelled) return true;

            const targetDervish = targetResult.result.cards[0];
            if (!targetDervish) return true;

            const destination = emptyBoardSpaceTargetRules.defaultTimeoutFallback(
              game,
              space =>
                space.player.equals(card.player) && space.position.zone === card.location
            );

            await targetDervish.moveToSpace(destination[0]);
            await targetDervish.wakeUp();

            return false;
          };

          for (let i = 0; i < 2; i++) {
            const shouldStop = await moveDervish();
            if (shouldStop) break;
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    getThreatScore: () => 1
  }
};
