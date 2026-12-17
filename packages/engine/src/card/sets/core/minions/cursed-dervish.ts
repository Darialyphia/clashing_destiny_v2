import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnDeathModifier } from '../../../../modifier/modifiers/on-death.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { BoardSpace } from '../../../../board/board-space.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { onDestroyedEvaluation } from '../../../../ai/minion-traits';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';
import { windDervish } from './wind-dervish';

export const cursedDervish: MinionBlueprint = {
  id: 'cursed-dervish',
  name: 'Cursed Dervish',
  description: dedent /*html*/ `
  <rt-trigger>On Destroyed</rt-trigger> Summon a <rt-card>Wind Dervish</rt-card> where I died.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/cursed-dervish'),
  sounds: {
    play: 'sfx_spell_icepillar_melt',
    attack: 'sfx_f6_seismicelemental_attack_impact',
    dealDamage: 'sfx_f2_lanternfox_death',
    takeDamage: 'sfx_neutral_golembloodshard_hit',
    death: 'sfx_f2_lanternfox_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 1,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    // the minion has already left the board when On Destroyed triggers
    let spaceOfDeath: BoardSpace | null = null;

    await card.modifiers.add(
      new OnDeathModifier<MinionCard>(game, card, {
        mixins: [
          // Wind Dervish is Ephemeral: it only lasts the turn
          onDestroyedEvaluation(game, card, player =>
            evaluateMinionSummoned(card.player, player, windDervish, {
              thisTurnOnly: true
            })
          ),
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_BEFORE_DESTROY,
            filter: event => event.data.card.equals(card),
            handler: () => {
              spaceOfDeath = card.position;
            }
          })
        ],
        async handler() {
          const space = spaceOfDeath;
          spaceOfDeath = null;
          if (!space?.isEmpty) return;

          const dervish = await card.player.generateCard<MinionCard>(
            windDervish.id,
            card.isFoil,
            card.foilEffectId
          );
          await dervish.playImmediatelyAt(space, { shouldExhaust: false });
        }
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
