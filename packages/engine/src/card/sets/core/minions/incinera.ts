import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import { isDefined } from '@game/shared';
import { BurnModifier } from '../../../../modifier/modifiers/burn.modifier';
import { OnScoreModifier } from '../../../../modifier/modifiers/on-score.modifier';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  BURN: 1
};

export const incinera: MinionBlueprint = {
  id: 'incinera',
  name: 'Incinera',
  description: dedent /*html*/ `
    <rt-keyword>Flanking</rt-keyword><br/>
    <rt-trigger>On Score</rt-trigger>: Inflict <rt-keyword>Burn ${CONFIG.BURN}</rt-keyword> to all enemies here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/incinera'),
  sounds: {
    play: 'sfx_spell_blindscorch',
    attack: 'sfx_spell_blaststarfire',
    dealDamage: 'sfx_spell_immolation_a',
    takeDamage: 'sfx_f4_engulfingshadow_attack_impact',
    death: 'sfx_f1_elyxstormblade_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 5,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new FlankingModifier(game, card));
    await card.modifiers.add(
      new OnScoreModifier(game, card, {
        async handler() {
          if (!card.battlefield) return;

          const enemies = card
            .battlefield!.opponentSpaces.map(space => space.card)
            .filter(isDefined)
            .filter(isMinion);

          for (const enemy of enemies) {
            await enemy.modifiers.add(
              new BurnModifier(game, card, {
                stacks: CONFIG.BURN
              })
            );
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
