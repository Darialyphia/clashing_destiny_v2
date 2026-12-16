import dedent from 'dedent';
import { isDefined } from '@game/shared';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { AirdropModifier } from '../../../../modifier/modifiers/airdrop.modifier';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  DAMAGE: 2
};

export const frostboneNaga: MinionBlueprint = {
  id: 'frostbone-naga',
  name: 'Frostbone Naga',
  description: dedent /*html*/ `
  <rt-keyword>Airdrop</rt-keyword>.
  <rt-location locations="battlefield"></rt-location> <rt-trigger>On Enter</rt-trigger> Deal ${CONFIG.DAMAGE} damage to all other minions here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/frostbone-naga'),
  sounds: {
    play: 'sfx_unit_deploy_2',
    attack: 'sfx_f4_siren_attack_swing',
    dealDamage: 'sfx_f6_ancientgrove_attack_impact',
    takeDamage: 'sfx_f4_siren_hit',
    death: 'sfx_f4_siren_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 6,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new AirdropModifier(game, card));

    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const battlefield = card.battlefield;
          if (!battlefield) return;

          const targets = battlefield.allSpaces
            .map(space => space.card)
            .filter(isDefined)
            .filter(isMinion)
            .filter(minion => !minion.equals(card));

          for (const minion of targets) {
            if (!minion.isAlive) continue;
            await minion.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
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
    shouldScore: () => 1,
    getThreatScore: () => 1
  }
};
