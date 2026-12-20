import dedent from 'dedent';
import type { ArtifactBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  formatStatsBuff,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { EquippedModifier } from '../../../../modifier/modifiers/equip.modifier';
import { OnKillModifier } from '../../../../modifier/modifiers/on-kill.modifier';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { abilityArtifactPersona, equipTargeting } from '../../../../ai/artifact-personas';
import { targetedAbilityHints } from '../../../../ai/ability-hints';
import { pickTarget } from '../../../../ai/targeting';
import { evaluateStatBuff } from '../../../../ai/evaluation';

const CONFIG = {
  BUFF: { cmd: 0, atk: 2, hp: 0 },
  INFLUENCE_STOLEN: 1
};

// the influence stolen On Kill is not evaluated
const equip = equipTargeting((game, card, target) =>
  evaluateStatBuff(game, card.player, target, CONFIG.BUFF)
);

export const spectralBlade: ArtifactBlueprint = {
  id: 'spectral-blade',
  name: 'Spectral Blade',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/spectral-blade'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  durability: 2,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    {
      id: 'spectral-blade-equip',
      label: 'Equip',
      description: dedent /*html*/ `
      <rt-keyword>Equip</rt-keyword>: Give the equipped minion ${formatStatsBuff(CONFIG.BUFF)} and "<rt-trigger>On Kill</rt-trigger> Steal ${CONFIG.INFLUENCE_STOLEN} influence here."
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
              new SimpleAttackBuffModifier('spectral-blade-atk-buff', game, card, {
                amount: CONFIG.BUFF.atk
              }),
              new OnKillModifier<MinionCard>(game, card, {
                async handler() {
                  if (!target.battlefield) return;

                  const { battlefield } = target;
                  await battlefield.opponentBattlefield.loseScore(
                    CONFIG.INFLUENCE_STOLEN
                  );
                  await battlefield.gainScore(CONFIG.INFLUENCE_STOLEN);
                }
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
