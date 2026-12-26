import dedent from 'dedent';
import {
  evaluateAoeDamage,
  evaluateStun,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { getMinionsAt, onEngageTrait } from '../../../../ai/minion-traits';
import type { Game } from '../../../../game/game';
import { LoyaltyModifier } from '../../../../modifier/modifiers/loyalty.modifier';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { chooseOne, evaluateBestChoice, type EffectChoice } from '../../../choose-one';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  LOYALTY: 1,
  STUN: 2,
  DAMAGE: 2
};

const getChoices = (
  game: Game,
  card: MinionCard,
  zone: BattlefieldZone
): [EffectChoice, EffectChoice] => {
  const enemies = getMinionsAt(card.player.opponent, zone);

  return [
    {
      id: 'stun',
      label: `Stun ${CONFIG.STUN} all enemies here`,
      evaluate: () =>
        enemies.reduce(
          (total, enemy) => total + evaluateStun(game, card.player, enemy, CONFIG.STUN),
          0
        ),
      apply: async () => {
        for (const enemy of enemies) {
          await enemy.modifiers.add(
            new StunnedModifier(game, card, { amount: CONFIG.STUN })
          );
        }
      }
    },
    {
      id: 'damage',
      label: `Deal ${CONFIG.DAMAGE} damage`,
      evaluate: () =>
        evaluateAoeDamage(
          game,
          card.player,
          () => new AbilityDamage(CONFIG.DAMAGE),
          enemies
        ),
      apply: async () => {
        for (const enemy of enemies) {
          await enemy.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
        }
      }
    }
  ];
};

export const faieBloodwing: MinionBlueprint = {
  id: 'faie-bloodwing',
  name: 'Faie Bloodwing',
  description: dedent /*html*/ `
  <rt-keyword>Loyalty ${CONFIG.LOYALTY}</rt-keyword>.
  <rt-trigger>On Engage</rt-trigger> Choose one: <rt-keyword>Stun ${CONFIG.STUN}</rt-keyword> all enemies here, or deal ${CONFIG.DAMAGE} damage to all enemies here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/faie-bloodwing'),
  sounds: {
    play: 'sfx_unit_deploy',
    attack: 'sfx_neutral_valehunter_attack_swing',
    dealDamage: 'sfx_neutral_gambitgirl_attack_impact',
    takeDamage: 'sfx_neutral_gambitgirl_hit',
    death: 'sfx_neutral_gambitgirl_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 7,
  manaSupply: 2,
  level: 4,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new LoyaltyModifier(game, card, { amount: CONFIG.LOYALTY }));

    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        fromlocation: 'base',
        location: 'battlefield',
        async handler() {
          const zone = card.battlefield?.zone;
          if (!zone || !getMinionsAt(card.player.opponent, zone).length) return;
          await chooseOne({ game, card, choices: getChoices(game, card, zone) });
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEngageTrait((game, card, space) =>
      evaluateBestChoice(getChoices(game, card, space.position.zone as BattlefieldZone))
    )
  )
};
