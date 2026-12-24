import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import type { MinionCard } from '../../../entities/minion.entity';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { TogglableModifierMixin } from '../../../../modifier/mixins/togglable.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { egg } from './egg';

const CONFIG = {
  buff: { cmd: 1, atk: 1, hp: 0 }
};

export const earthWalker: MinionBlueprint = {
  id: 'earth-walker',
  name: 'Earth Walker',
  description: dedent /*html*/ `
  While you control an <rt-card>Egg</rt-card>, I have ${formatStatsBuff(CONFIG.buff)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/earth-walker'),
  sounds: {
    play: 'sfx_screenshake',
    attack: 'sfx_neutral_earthwalker_attack_swing',
    dealDamage: 'sfx_neutral_earthwalker_attack_impact',
    takeDamage: 'sfx_neutral_earthwalker_hit',
    death: 'sfx_neutral_earthwalker_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new Modifier<MinionCard>('earth-walker', game, card, {
        mixins: [
          new TogglableModifierMixin(game, () =>
            card.player.minions.some(minion => minion.blueprintId === egg.id)
          ),
          new MinionInterceptorModifierMixin(game, {
            key: 'commandment',
            interceptor: value => value + CONFIG.buff.cmd
          }),
          new MinionInterceptorModifierMixin(game, {
            key: 'atk',
            interceptor: value => value + CONFIG.buff.atk
          }),
          new MinionInterceptorModifierMixin(game, {
            key: 'maxHp',
            interceptor: value => value + CONFIG.buff.hp
          })
        ]
      })
    );
  },
  async onPlay() {},
  // its stats include the bonus while it has it
  aiHints: defaultAIMinion
};
