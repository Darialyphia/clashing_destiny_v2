import dedent from 'dedent';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  MOVES_PER_TURN: 2
};

export const windrunner: MinionBlueprint = {
  id: 'windrunner',
  name: 'Windrunner',
  description: dedent /*html*/ `
  <rt-keyword>Flanking</rt-keyword>.
  I can move twice per turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/windrunner'),
  sounds: {
    play: 'sfx_spell_nethersummoning',
    attack: 'sfx_neutral_ubo_attack_swing',
    dealDamage: 'sfx_neutral_ubo_attack_impact',
    takeDamage: 'sfx_neutral_gro_hit',
    death: 'sfx_neutral_amu_attack_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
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
    await card.modifiers.add(new FlankingModifier(game, card));

    await card.modifiers.add(
      new Modifier<MinionCard>('windrunner-moves', game, card, {
        mixins: [
          new MinionInterceptorModifierMixin(game, {
            key: 'manualMovesPerTurn',
            interceptor: value => Math.max(value, CONFIG.MOVES_PER_TURN)
          })
        ]
      })
    );
  },
  async onPlay() {},
  // each move is evaluated on its own: what the second one allows is not
  aiHints: defaultAIMinion
};
