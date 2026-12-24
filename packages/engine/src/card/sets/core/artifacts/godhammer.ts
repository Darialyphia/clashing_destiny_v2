import dedent from 'dedent';
import type { ArtifactBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  formatStatsBuff,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { evaluateEggLaid, getHatchling, layEgg } from '../../../egg-utils';
import { GAME_EVENTS } from '../../../../game/game.events';
import { EquippedModifier } from '../../../../modifier/modifiers/equip.modifier';
import { OnKillModifier } from '../../../../modifier/modifiers/on-kill.modifier';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { abilityArtifactPersona, equipTargeting } from '../../../../ai/artifact-personas';
import { targetedAbilityHints } from '../../../../ai/ability-hints';
import { pickTarget } from '../../../../ai/targeting';
import { evaluateStatBuff, predictCombat } from '../../../../ai/evaluation';

const CONFIG = {
  BUFF: { cmd: 0, atk: 2, hp: 0 }
};

// an Egg is laid again as an Egg of the same minion, rather than as an Egg of an Egg
const getReborn = (killed: MinionCard) => getHatchling(killed) ?? killed.blueprint;

// the Eggs laid On Kill are only evaluated when attacking
const equip = equipTargeting((game, card, target) =>
  evaluateStatBuff(game, card.player, target, CONFIG.BUFF)
);

export const godhammer: ArtifactBlueprint = {
  id: 'godhammer',
  name: 'Godhammer',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/godhammer'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.EPIC,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  durability: 2,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    {
      id: 'godhammer-equip',
      label: 'Equip',
      description: dedent /*html*/ `
      <rt-keyword>Equip</rt-keyword>: Give the equipped minion ${formatStatsBuff(CONFIG.BUFF)} and "<rt-trigger>On Kill</rt-trigger> Summon an <rt-card>Egg</rt-card> of the destroyed minion here."
      `,
      manaCost: 2,
      canUse: (game, card) => singleAllyMinionTargetRules.canPlay(game, card),
      getTargets: (game, card) =>
        singleAllyMinionTargetRules.getTargets({
          game,
          card,
          canCancel: true,
          timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(game, card),
          aiHints: {
            shouldPick: pickTarget(equip)
          }
        }),
      async onResolve(game, card, targets) {
        const target = targets.cards[0] as MinionCard;
        if (!target) return;

        if (card.modifiers.has(EquippedModifier)) {
          await card.modifiers.remove(EquippedModifier);
        }

        await card.modifiers.add(
          new EquippedModifier(game, card, {
            attachedTo: target,
            modifiersToAdd: [
              new SimpleAttackBuffModifier('godhammer-atk-buff', game, card, {
                amount: CONFIG.BUFF.atk
              }),
              new OnKillModifier<MinionCard>(game, card, {
                async handler(event) {
                  const reborn = getReborn(event.data.card as MinionCard);
                  await game.emit(
                    GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                    new CardEffectTriggeredEvent({
                      card,
                      message: `Godhammer summons an Egg of ${reborn.name}.`
                    })
                  );
                  const position = target.position?.zone.find(space => space.isEmpty);
                  if (!position) return;
                  await layEgg(game, card, reborn, { space: position });
                },
                mixins: [
                  new AIEvaluationInterceptorMixin<'attack', MinionCard>(game, {
                    key: 'attack',
                    interceptor(value, { player, attacker, target: defender }) {
                      if (!attacker.equals(target)) return value;
                      const { targetDies, attackerDies, damageToAttacker } =
                        predictCombat(attacker, defender);
                      // it breaks before the defender is destroyed
                      const isBroken =
                        damageToAttacker > 0 && card.remainingDurability <= 1;
                      if (!targetDies || attackerDies || isBroken) return value;
                      return (
                        value + evaluateEggLaid(card.player, player, getReborn(defender))
                      );
                    }
                  })
                ]
              })
            ]
          })
        );
      },
      aiHints: targetedAbilityHints(equip)
    }
  ],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: abilityArtifactPersona(equip)
};
