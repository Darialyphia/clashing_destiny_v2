import dedent from 'dedent';
import type { ArtifactBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { EquippedModifier } from '../../../../modifier/modifiers/equip.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { abilityArtifactPersona, equipTargeting } from '../../../../ai/artifact-personas';
import { targetedAbilityHints } from '../../../../ai/ability-hints';
import { pickTarget } from '../../../../ai/targeting';
import { evaluateStatBuff } from '../../../../ai/evaluation';

const equip = equipTargeting((game, card, target) =>
  evaluateStatBuff(game, card.player, target, { cmd: 1, atk: 1 })
);

export const tutorialArclyteRegalia: ArtifactBlueprint = {
  id: 'tutorial-arclyte-regalia',
  name: 'Arclyte Regalia',
  description: '',
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('artifacts/arclyte-regalia'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.TOKEN,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  durability: 2,
  speed: CARD_SPEED.SLOW,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    {
      id: 'tutorial-arclyte-regalia-equip',
      label: 'Equip',
      description: dedent /*html*/ `
      <rt-keyword>Equip</rt-keyword>: The equipped minion has +1/+1/+0.
      `,
      manaCost: 1,
      canUse: (game, card) => singleAllyMinionTargetRules.canPlay(game, card),
      getTargets: (game, card) =>
        singleAllyMinionTargetRules.getTargets({
          game,
          card,
          // the mana is paid before choosing the target, so cancelling would waste it
          canCancel: false,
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
              new SimpleStatsBuffModifier('tutorial-arclyte-regalia-buff', game, card, {
                cmd: 1,
                atk: 1,
                hp: 0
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
