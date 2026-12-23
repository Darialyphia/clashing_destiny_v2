import dedent from 'dedent';
import type { ArtifactBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { EquippedModifier } from '../../../../modifier/modifiers/equip.modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { SimpleCommandmentBuffModifier } from '../../../../modifier/modifiers/simple-commandment-modifier';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { FACTION_IDS } from '../../../factions/factions';
import { abilityArtifactPersona, equipTargeting } from '../../../../ai/artifact-personas';
import { targetedAbilityHints } from '../../../../ai/ability-hints';
import { pickTarget } from '../../../../ai/targeting';
import { evaluateStatBuff } from '../../../../ai/evaluation';

const CONFIG = {
  COMMANDMENT_BUFF: 1,
  DAMAGE_PREVENTED: 2
};

// the damage prevention is not evaluated
const equip = equipTargeting((game, card, target) =>
  evaluateStatBuff(game, card.player, target, { cmd: CONFIG.COMMANDMENT_BUFF })
);

export const arclyteRegalia: ArtifactBlueprint = {
  id: 'arclyte-regalia',
  name: 'Arclyte Regalia',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/arclyte-regalia'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  durability: 2,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    {
      id: 'arclyte-regalia-equip',
      label: 'Equip',
      description: dedent /*html*/ `
      <rt-keyword>Equip</rt-keyword>: Give the equipped minion +${CONFIG.COMMANDMENT_BUFF}/+0/+0 and <br/> "<rt-timing>Start of turn</rt-timing>The next time this takes damage, prevent ${CONFIG.DAMAGE_PREVENTED} of that damage.".
      `,
      manaCost: 1,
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
              new SimpleCommandmentBuffModifier('cyclone-mask-atk-buff', game, card, {
                amount: CONFIG.COMMANDMENT_BUFF
              }),
              new WhileOnBattlefieldModifier<MinionCard>(
                'arclyte-regalia-damage-absorb',
                game,
                card,
                {
                  mixins: [
                    new MinionInterceptorModifierMixin(game, {
                      key: 'receivedDamage',
                      interceptor(value) {
                        if (target.damageTracker.damageInstancesThisTurn.length === 0) {
                          value -= CONFIG.DAMAGE_PREVENTED;
                        }
                        return value;
                      }
                    })
                  ]
                }
              )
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
