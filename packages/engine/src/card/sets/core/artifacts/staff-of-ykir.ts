import dedent from 'dedent';
import type { ArtifactBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { ArtifactCard } from '../../../entities/artifact.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { EquippedModifier } from '../../../../modifier/modifiers/equip.modifier';
import { OnDeathModifier } from '../../../../modifier/modifiers/on-death.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { abilityArtifactPersona, equipTargeting } from '../../../../ai/artifact-personas';
import { targetedAbilityHints } from '../../../../ai/ability-hints';
import { pickTarget } from '../../../../ai/targeting';
import { evaluateStatBuff } from '../../../../ai/evaluation';

const CONFIG = {
  ATTACK_BUFF: 2
};

const equip = equipTargeting((game, card, target) =>
  evaluateStatBuff(game, card.player, target, { atk: CONFIG.ATTACK_BUFF })
);

export const staffOfYkir: ArtifactBlueprint = {
  id: 'staff-of-ykir',
  name: 'Staff of Ykir',
  description: dedent /*html*/ `
  <rt-trigger>On Destroyed</rt-trigger>: return this to your hand.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/staff-of-ykir'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  durability: 1,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    {
      id: 'staff-of-ykir-equip',
      label: 'Equip',
      description: dedent /*html*/ `
      <rt-keyword>Equip</rt-keyword>: Give the equipped minion +0/+${CONFIG.ATTACK_BUFF}/+0.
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
              new SimpleAttackBuffModifier('staff-of-ykir-atk-buff', game, card, {
                amount: CONFIG.ATTACK_BUFF
              })
            ]
          })
        );
      },
      aiHints: targetedAbilityHints(equip)
    }
  ],
  canPlay: () => true,
  async onInit(game, card) {
    await card.modifiers.add(
      new OnDeathModifier<ArtifactCard>(game, card, {
        async handler() {
          await card.addToHand();
        }
      })
    );
  },
  async onPlay() {},
  aiHints: abilityArtifactPersona(equip)
};
