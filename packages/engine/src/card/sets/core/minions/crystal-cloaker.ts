import dedent from 'dedent';
import {
  evaluateDestroy,
  isThreatenedOnBattlefield,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { getEnemyInFront, onMoveTrait } from '../../../../ai/minion-traits';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { StealthModifier } from '../../../../modifier/modifiers/stealth.modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const crystalCloaker: MinionBlueprint = {
  id: 'crystal-cloaker',
  name: 'Crystal Cloaker',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> While there is no enemy in front of me, I have <rt-keyword>Stealth</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/crystal-cloaker'),
  sounds: {
    play: 'sfx_spell_amplification',
    attack: 'sfx_f6_icebeetle_attack_swing',
    dealDamage: 'sfx_f6_icebeetle_attack_impact',
    takeDamage: 'sfx_f6_icebeetle_hit',
    death: 'sfx_f6_icebeetle_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 1,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('crystal-cloaker', game, card, {
        mixins: [
          // an aura on itself: losing it leaves the Stealth it has from elsewhere
          new CardAuraModifierMixin<MinionCard>(game, card, {
            isElligible: candidate =>
              candidate.equals(card) &&
              !!card.position &&
              !getEnemyInFront(card, card.position),
            getModifiers: () => [new StealthModifier(game, card)]
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // it cannot be attacked there while it is ready: moving where it would be destroyed is safe
    onMoveTrait(
      (game, card, space) => {
        const isInDanger =
          !getEnemyInFront(card, space) &&
          card.shouldSwitchInitiativeAfterMovingManually &&
          isThreatenedOnBattlefield(card, space.position.zone as BattlefieldZone);
        return isInDanger ? -evaluateDestroy(game, card.player, card) : 0;
      },
      { to: 'battlefield' }
    )
  )
};
