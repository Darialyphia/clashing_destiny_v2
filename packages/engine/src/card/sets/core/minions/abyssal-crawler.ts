import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { VulnerableModifier } from '../../../../modifier/modifiers/vulnerable.modifier';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { getEnemyInFront, onEngageTrait } from '../../../../ai/minion-traits';
import { evaluateStatBuff } from '../../../../ai/evaluation';

const CONFIG = {
  VULNERABLE: 1
};

export const abyssalCrawler: MinionBlueprint = {
  id: 'abyssal-crawler',
  name: 'Abyssal Crawler',
  description: dedent /*html*/ `
  <rt-trigger>On Engage</rt-trigger> Inflict <rt-keyword>Vulnerable ${CONFIG.VULNERABLE}</rt-keyword> to the enemy minion in front of me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/abyssal-crawler'),
  sounds: {
    play: 'sfx_f4_blacksolus_attack_swing',
    attack: 'sfx_f4_crawler_attack_swing',
    dealDamage: 'sfx_f4_crawler_hit',
    takeDamage: 'sfx_f4_crawler_attack_impact',
    death: 'sfx_f4_crawler_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 2,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        fromlocation: 'base',
        location: 'battlefield',
        async handler() {
          const inFront = card.position?.inFront?.card;
          if (!inFront || !isMinion(inFront)) return;

          await inFront.modifiers.add(
            new VulnerableModifier(game, card, { amount: CONFIG.VULNERABLE })
          );
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // every hit it takes deals more: at least as good as it losing that much health
    onEngageTrait((game, card, space) => {
      const enemy = getEnemyInFront(card, space);
      return enemy
        ? evaluateStatBuff(game, card.player, enemy, { hp: -CONFIG.VULNERABLE })
        : 0;
    })
  )
};
