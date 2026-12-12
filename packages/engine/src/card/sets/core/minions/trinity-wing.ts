import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { DoubleAttackModifier } from '../../../../modifier/modifiers/double-attack.modifier';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import { ProtectorModifier } from '../../../../modifier/modifiers/protector.modifier';

export const trinityWing: MinionBlueprint = {
  id: 'trinity-wing',
  name: 'Trinity Wing',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Choose one: I gain <rt-keyword>Protector</rt-keyword>, <rt-keyword>Double Attack</rt-keyword> or <rt-keyword>Flanking</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/trinity-wing'),
  sounds: {
    play: 'sfx_unit_deploy_2',
    attack: 'sfx_spell_blindscorch',
    dealDamage: 'sfx_f2_lanternfox_attack_impact',
    takeDamage: 'sfx_f2_jadeogre_hit',
    death: 'sfx_f6_draugarlord_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 5,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const answer = await game.interaction.askQuestion({
            player: card.player,
            source: card,
            canCancel: false,
            questionId: 'trinity-wing-choice',
            label: 'Choose a keyword for Trinity Wing',
            timeoutFallback: 'protector',
            choices: [
              { id: 'protector', label: 'Protector', aiHints: { shouldPick: () => 1 } },
              {
                id: 'double-attack',
                label: 'Double Attack',
                aiHints: { shouldPick: () => 1 }
              },
              { id: 'flanking', label: 'Flanking', aiHints: { shouldPick: () => 1 } }
            ]
          });
          if (answer.cancelled) return;

          if (answer.result === 'protector') {
            await card.modifiers.add(new ProtectorModifier(game, card));
          } else if (answer.result === 'double-attack') {
            await card.modifiers.add(new DoubleAttackModifier(game, card));
          } else if (answer.result === 'flanking') {
            await card.modifiers.add(new FlankingModifier(game, card));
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
