import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion, formatStatsBuff } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { ShieldModifier } from '../../../../modifier/modifiers/shield.modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { statAuraTrait } from '../../../../ai/minion-traits';

const CONFIG = {
  ENEMY_DEBUFF: { cmd: -1, atk: 0, hp: 0 }
};

export const saphireSeer: MinionBlueprint = {
  id: 'sapphire-seer',
  name: 'Sapphire Seer',
  description: dedent /*html*/ `
  <rt-keyword>Shield</rt-keyword><br/>
  <rt-location locations="battlefield"></rt-location> Enemies here have ${formatStatsBuff(CONFIG.ENEMY_DEBUFF)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/sapphire-seer'),
  sounds: {
    play: 'sfx_spell_diretidefrenzy',
    attack: 'sfx_neutral_spiritscribe_attack_swing',
    dealDamage: 'sfx_neutral_spiritscribe_impact',
    takeDamage: 'sfx_neutral_spiritscribe_hit',
    death: 'sfx_neutral_spiritscribe_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new ShieldModifier(game, card));
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('sapphire-seer', game, card, {
        mixins: [
          new CardAuraModifierMixin(game, card, {
            isElligible(candidate) {
              return (
                isMinion(candidate) &&
                candidate.isEnemy(card) &&
                candidate.location === card.location
              );
            },
            getModifiers() {
              return [
                new SimpleStatsBuffModifier('sapphire-seer-cmd-debuff', game, card, {
                  ...CONFIG.ENEMY_DEBUFF
                })
              ];
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    statAuraTrait(CONFIG.ENEMY_DEBUFF, 'enemies')
  )
};
