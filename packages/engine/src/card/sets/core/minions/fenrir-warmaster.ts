import dedent from 'dedent';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { onDestroyedEvaluation } from '../../../../ai/minion-traits';
import type { BoardSpace } from '../../../../board/board-space.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { OnDeathModifier } from '../../../../modifier/modifiers/on-death.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import { ghostWolf } from './ghost-wolf';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const fenrirWarmaster: MinionBlueprint = {
  id: 'fenrir-warmaster',
  name: 'Fenrir Warmaster',
  description: dedent /*html*/ `
  <rt-trigger>On Destroyed</rt-trigger> Summon a <rt-card>Ghost Wolf</rt-card> where I died.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/fenrir-warmaster'),
  sounds: {
    play: 'sfx_spell_amplification',
    attack: 'sfx_f6_fenrirwarmaster_attack_swing',
    dealDamage: 'sfx_f6_fenrirwarmaster_attack_impact',
    takeDamage: 'sfx_f6_fenrirwarmaster_hit',
    death: 'sfx_f6_fenrirwarmaster_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    // the minion has already left the board when On Destroyed triggers
    let spaceOfDeath: BoardSpace | null = null;

    await card.modifiers.add(
      new OnDeathModifier<MinionCard>(game, card, {
        mixins: [
          onDestroyedEvaluation(game, card, player =>
            evaluateMinionSummoned(card.player, player, ghostWolf)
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

          const wolf = await card.player.generateCard<MinionCard>(
            ghostWolf.id,
            card.isFoil,
            card.foilEffectId
          );
          await wolf.playImmediatelyAt(space, { shouldExhaust: false });
        }
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
