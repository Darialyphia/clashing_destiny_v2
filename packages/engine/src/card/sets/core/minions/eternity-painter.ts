import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isSpell } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import {
  EchoedModifier,
  EchoModifier
} from '../../../../modifier/modifiers/echo.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import type { SpellCard } from '../../../entities/spell.entity';
import { FACTION_IDS } from '../../../factions/factions';

export const eternityPainter: MinionBlueprint = {
  id: 'eternity-painter',
  name: 'Eternity Painter',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location>: Your spells have <rt-keyword>Echo</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/eternity-painter'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_sai_attack_swing',
    dealDamage: 'sfx_neutral_sai_attack_impact',
    takeDamage: 'sfx_neutral_gro_hit',
    death: 'sfx_neutral_yun_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('eternity-painter-aura', game, card, {
        mixins: [
          new CardAuraModifierMixin<SpellCard>(game, card, {
            isElligible(candidate) {
              return (
                isSpell(candidate) &&
                candidate.isAlly(card) &&
                !candidate.modifiers.has(EchoedModifier)
              );
            },
            getModifiers() {
              return [new EchoModifier(game, card)];
            }
          })
        ]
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
