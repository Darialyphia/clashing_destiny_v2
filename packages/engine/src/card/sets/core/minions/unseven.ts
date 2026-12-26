import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleMinionTargetRules } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { AttackerModifier } from '../../../../modifier/modifiers/attacker.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { TogglableModifierMixin } from '../../../../modifier/mixins/togglable.mixin';
import { EmpoweredModifier } from '../../../../modifier/modifiers/empowered.modifier';
import { evaluateStatBuff } from '../../../../ai/evaluation';
import { ShieldModifier } from '../../../../modifier/modifiers/shield.modifier';

export const unseven: MinionBlueprint = {
  id: 'unseven',
  name: 'Unseven',
  description: dedent /*html*/ `
  <rt-location locations="battlefield" ></rt-location>While <rt-keyword>Empowered</rt-keyword>, I have <rt-keyword>Attacker X</rt-keyword> where X is equal to your influence here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/unseven'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_f2_chakriavatar_attack_swing',
    dealDamage: 'sfx_neutral_arakiheadhunter_impact',
    takeDamage: 'sfx_neutral_arakiheadhunter_hit',
    death: 'sfx_f2_mage4winds_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [
    {
      id: 'unseven-empower',
      label: 'Empower Unseven',
      description: 'Empower me and give me <rt-keyword>Shield</rt-keyword>.',
      manaCost: 3,
      canUse: (game, card) => !card.modifiers.has(EmpoweredModifier),
      getTargets: (game, card) =>
        singleMinionTargetRules.getTargets({
          game,
          card,
          predicate: minion => minion.equals(card),
          aiHints: {
            shouldPick: () => 1
          },
          timeoutFallback: []
        }),
      async onResolve(game, card) {
        await card.modifiers.add(new EmpoweredModifier(game, card));
        await card.modifiers.add(new ShieldModifier(game, card));
      },
      aiHints: {
        // Attacker X: worth X attack where I am now, nothing in base
        shouldUse: (game, card) =>
          evaluateStatBuff(game, card.player, card, {
            atk: card.battlefield?.commandmentScore ?? 0
          })
      }
    }
  ],
  async onInit(game, card) {
    await card.modifiers.add(
      new AttackerModifier(game, card, {
        amount: () => card.battlefield?.commandmentScore ?? 0,
        mixins: [
          new TogglableModifierMixin(
            game,
            () => card.isOnBattlefield && card.modifiers.has(EmpoweredModifier)
          )
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
