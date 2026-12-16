import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { Modifier } from '../../../../modifier/modifier.entity';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import { ShieldModifier } from '../../../../modifier/modifiers/shield.modifier';
import { MinionCard } from '../../../entities/minion.entity';

export const windcliffeAlarmist: MinionBlueprint = {
  id: 'windcliffe-alarmist',
  name: 'Windcliffe Alarmist',
  description: dedent /*html*/ `
  After I attack, give me a <rt-keyword>Shield</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/windcliffe-alarmist'),
  sounds: {
    play: 'sfx_spell_immolation_b',
    attack: 'sfx_neutral_rook_attack_swing',
    dealDamage: 'sfx_neutral_rook_attack_impact',
    takeDamage: 'sfx_f2_kaidoassassin_hit',
    death: 'sfx_neutral_windstopper_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new Modifier<MinionCard>('windcliffe-alarmist', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.AFTER_RESOLVE_COMBAT,
            filter(event) {
              return (
                event.data.attacker.equals(card) && !card.modifiers.has(ShieldModifier)
              );
            },
            async handler() {
              await card.modifiers.add(new ShieldModifier(game, card));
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
