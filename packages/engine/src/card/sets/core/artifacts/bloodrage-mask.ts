import dedent from 'dedent';
import type { ArtifactBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  isMinion,
  isSpell,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { EquippedModifier } from '../../../../modifier/modifiers/equip.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { isDefined } from '@game/shared';
import { AbilityDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { abilityArtifactPersona, equipTargeting } from '../../../../ai/artifact-personas';
import { targetedAbilityHints } from '../../../../ai/ability-hints';
import { pickTarget } from '../../../../ai/targeting';
import { evaluateStatBuff } from '../../../../ai/evaluation';

const CONFIG = {
  ATTACK_BUFF: 2,
  DAMAGE: 1
};

// the damage when a spell is played is not evaluated
const equip = equipTargeting((game, card, target) =>
  evaluateStatBuff(game, card.player, target, { atk: CONFIG.ATTACK_BUFF })
);

export const bloodrageMask: ArtifactBlueprint = {
  id: 'bloodrageMask',
  name: 'Bloodrage Mask',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/bloodrage-mask'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  durability: 3,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    {
      id: 'bloodrage-mask-equip',
      label: 'Equip',
      description: dedent /*html*/ `
      <rt-keyword>Equip</rt-keyword>: Give the equipped minion +0/+${CONFIG.ATTACK_BUFF}/+0 and "<rt-location locations="battlefield"></rt-location> When you play a Spell, deal ${CONFIG.DAMAGE} damage to all minions here."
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
              new SimpleAttackBuffModifier('cyclone-mask-atk-buff', game, card, {
                amount: CONFIG.ATTACK_BUFF
              }),
              new WhileOnBattlefieldModifier<MinionCard>(
                'bloodrage-mask-spellwatch',
                game,
                card,
                {
                  mixins: [
                    new GameEventModifierMixin(game, {
                      eventName: GAME_EVENTS.CARD_AFTER_PLAY,
                      filter: event =>
                        isSpell(event.data.card) &&
                        event.data.card.player.equals(target.player),
                      async handler() {
                        const minionsToDamage = target
                          .battlefield!.spaces.map(space => space.card)
                          .filter(isDefined)
                          .filter(isMinion);
                        for (const minion of minionsToDamage) {
                          await minion.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
                        }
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
