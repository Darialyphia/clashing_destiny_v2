import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import { isDefined } from '@game/shared';
import { BurnModifier } from '../../../../modifier/modifiers/burn.modifier';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateAoeDamage, type BattlefieldZone } from '../../../../ai/evaluation';
import { getMinionsAt, onEngageTrait } from '../../../../ai/minion-traits';
import { AbilityDamage } from '../../../../utils/damage';
import type { MinionCard } from '../../../entities/minion.entity';
import type { Game } from '../../../../game/game';

const getBurn = (minion: MinionCard) => minion.modifiers.get(BurnModifier)?.stacks ?? 0;

/**
 * splits the damage one point at a time, never assigning a target more than what destroys it
 */
const splitDamage = async (
  game: Game,
  source: MinionCard,
  targets: MinionCard[],
  amount: number
) => {
  const assigned = new Map<MinionCard, number>();
  for (let i = 0; i < amount; i++) {
    const candidates = targets.filter(
      target => target.isAlive && (assigned.get(target) ?? 0) < target.remainingHp
    );
    if (!candidates.length) break;
    const target = candidates[game.rngSystem.nextInt(candidates.length - 1)];
    assigned.set(target, (assigned.get(target) ?? 0) + 1);
  }

  for (const [target, damage] of assigned) {
    await target.takeDamage(source, new AbilityDamage(damage));
  }
};

export const incinera: MinionBlueprint = {
  id: 'incinera',
  name: 'Incinera',
  description: dedent /*html*/ `
    <rt-keyword>Flanking</rt-keyword><br/>
    <rt-trigger>On Engage</rt-trigger>: Enemies here with <rt-keyword>Burn</rt-keyword> deal damage equal to their <rt-keyword>Burn</rt-keyword>, randomly split among enemies here.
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
  rarity: RARITIES.COMMON,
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
      new OnMoveModifier(game, card, {
        location: 'battlefield',
        fromlocation: 'base',
        async handler() {
          const enemies =
            card.battlefield?.opponentSpaces
              .map(space => space.card)
              .filter(isDefined)
              .filter(isMinion) ?? [];

          // every burning enemy deals its damage, even one destroyed by the others
          const sources = enemies.map(enemy => ({ enemy, burn: getBurn(enemy) }));
          for (const { enemy, burn } of sources) {
            await splitDamage(game, enemy, enemies, burn);
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEngageTrait((game, card, space) => {
      const enemies = getMinionsAt(
        card.player.opponent,
        space.position.zone as BattlefieldZone
      );
      const damage = enemies.reduce((total, enemy) => total + getBurn(enemy), 0);
      if (damage === 0) return 0;

      // the split is random: the average worth of a single enemy taking it all
      return (
        evaluateAoeDamage(game, card.player, () => new AbilityDamage(damage), enemies) /
        enemies.length
      );
    })
  )
};
