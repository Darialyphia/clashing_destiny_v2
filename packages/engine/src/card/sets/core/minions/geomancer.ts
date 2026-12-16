import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { askMandatoryYesNoQuestion } from '../../../card-actions-utils';
import { FACTION_IDS } from '../../../factions/factions';
import { onMoveTrait, getEnemyInFront } from '../../../../ai/minion-traits';
import { evaluateExhaust, evaluateManaGained } from '../../../../ai/evaluation';

const CONFIG = {
  MANA_COST: 1
};

export const geomancer: MinionBlueprint = {
  id: 'geomancer',
  name: 'Geomancer',
  description: dedent /*html*/ `
  <rt-keyword>Flanking</rt-keyword>.
  <rt-trigger>On Engage</rt-trigger> You may pay <rt-mana>${CONFIG.MANA_COST}</rt-mana> to exhaust the enemy in front of me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/geomancer'),
  sounds: {
    play: 'sfx_spell_deathstrikeseal',
    attack: 'sfx_f2_mage4winds_attack_swing',
    dealDamage: 'sfx_f2_mage4winds_impact',
    takeDamage: 'sfx_f2_mage4winds_hit',
    death: 'sfx_f2_mage4winds_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new FlankingModifier(game, card));

    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        location: 'battlefield',
        async handler() {
          const inFront = card.position?.inFront?.card;
          if (!inFront || !isMinion(inFront) || !inFront.isEnemy(card)) return;
          if (inFront.isExhausted || !card.player.canSpendMana(CONFIG.MANA_COST)) return;

          const shouldPay = await askMandatoryYesNoQuestion({
            game,
            card,
            questionId: 'geomancer-exhaust',
            aiChoice: 'yes',
            label: `Pay <rt-mana>${CONFIG.MANA_COST}</rt-mana> to exhaust ${inFront.blueprint.name} ?`
          });
          if (!shouldPay) return;

          await card.player.spendMana(CONFIG.MANA_COST);
          await inFront.exhaust();
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onMoveTrait(
      (game, card, space) => {
        const enemy = getEnemyInFront(card, space);
        if (!enemy || enemy.isExhausted) return 0;
        if (!card.player.canSpendMana(CONFIG.MANA_COST)) return 0;
        return (
          evaluateExhaust(game, card.player, enemy) +
          evaluateManaGained(card.player, card.player, -CONFIG.MANA_COST)
        );
      },
      { to: 'battlefield' }
    )
  )
};
