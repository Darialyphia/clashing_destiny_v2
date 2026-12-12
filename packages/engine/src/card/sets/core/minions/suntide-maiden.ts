import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { ZealModifier } from '../../../../modifier/modifiers/zeal.modifier';
import { isDefined } from '@game/shared';
import { FACTION_IDS } from '../../../factions/factions';
import { Modifier } from '../../../../modifier/modifier.entity';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { MinionCard } from '../../../entities/minion.entity';

export const suntideMaiden: MinionBlueprint = {
  id: 'suntide-maiden',
  name: 'Suntide Maiden',
  description: dedent /*html*/ `
  <rt-keyword>Zeal 4</rt-keyword>: gain <rt-timing>End of Turn</rt-timing>: heal me and my allies here for 3.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/suntide-maiden'),
  sounds: {
    play: 'sfx_spell_immolation_b',
    attack: 'sfx_neutral_gambitgirl_attack_swing',
    dealDamage: 'sfx_neutral_jaxtruesight_death',
    takeDamage: 'sfx_neutral_luxignis_hit',
    death: 'sfx_neutral_pandora_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new ZealModifier('suntide-maiden-zeal', game, card, {
        amount: 4,
        zealedModifiers: [
          new Modifier<MinionCard>('suntide-maiden-end-of-turn-heal', game, card, {
            mixins: [
              new GameEventModifierMixin(game, {
                eventName: GAME_EVENTS.TURN_END,
                async handler() {
                  if (!card.isOnBattlefield) return;
                  const minionsToHeal =
                    card.battlefield?.spaces
                      .map(space => space.card)
                      .filter(isDefined)
                      .filter(isMinion)
                      .filter(minion => minion.isAlly(card)) ?? [];
                  for (const minion of minionsToHeal) {
                    await minion.heal(3);
                  }
                }
              })
            ]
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
    getThreatScore: () => 1
  }
};
