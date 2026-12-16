import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { discardFromHand, statsBuff } from '../../../card-actions-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  ATTACK_BUFF: 2,
  HP_BUFF: 2
};

export const maw: MinionBlueprint = {
  id: 'maw',
  name: 'Maw',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> You may discard a card. If you do, I gain +0/+${CONFIG.ATTACK_BUFF}/+${CONFIG.HP_BUFF}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/maw'),
  sounds: {
    play: 'sfx_neutral_luxignis_death',
    attack: 'sfx_f6_frostwyvern_attack_swing',
    dealDamage: 'sfx_neutral_beastphasehound_attack_impact',
    takeDamage: 'sfx_neutral_beastphasehound_hit',
    death: 'sfx_f6_frostwyvern_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 1,
  commandment: 0,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const { discardedCards } = await discardFromHand(game, card, {
            min: 0,
            max: 1
          });
          if (!discardedCards?.length) return;

          await statsBuff(game, card, card, {
            modifierType: 'maw-feast',
            atk: CONFIG.ATTACK_BUFF,
            maxHp: CONFIG.HP_BUFF
          });
        }
      })
    );
  },
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    shouldScore: () => 1,
    getThreatScore: () => 1
  }
};
