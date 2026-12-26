import dedent from 'dedent';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { onDestroyedEvaluation } from '../../../../ai/minion-traits';
import type { BoardSpace } from '../../../../board/board-space.entity';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { KeywordModifierMixin } from '../../../../modifier/mixins/keyword.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { KEYWORDS } from '../../../card-keywords';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { summonWall } from '../../../wall-utils';
import { iceBarrier } from './ice-barrier';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const ENTOMB_ID = 'draugar-lord-entomb';

/**
 * On Destroyed: something takes the place of the minion, on the same side of the board
 * for the AI, destroying it brings a Draugar Lord back sooner or later
 */
class ReplaceOnDestroyedModifier extends Modifier<MinionCard> {
  constructor(
    modifierType: string,
    game: Game,
    source: MinionCard,
    target: MinionCard,
    options: {
      name: string;
      description: string;
      replace: (space: BoardSpace) => Promise<void>;
    }
  ) {
    // the minion has already left the board when On Destroyed triggers
    let spaceOfDeath: BoardSpace | null = null;

    super(modifierType, game, source, {
      name: options.name,
      description: options.description,
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.ON_DESTROYED),
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.CARD_BEFORE_DESTROY,
          filter: event => event.data.card.equals(target),
          handler: () => {
            spaceOfDeath = target.position;
          }
        }),
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.CARD_AFTER_DESTROY,
          filter: event => event.data.card.equals(target),
          async handler() {
            const space = spaceOfDeath;
            spaceOfDeath = null;
            if (!space?.isEmpty) return;

            await game.emit(
              GAME_EVENTS.CARD_EFFECT_TRIGGERED,
              new CardEffectTriggeredEvent({
                card: target,
                message: `${target.blueprint.name} triggers its On Destroyed effect.`
              })
            );
            await options.replace(space);
          }
        }),
        onDestroyedEvaluation(game, target, player =>
          evaluateMinionSummoned(target.player, player, draugarLord)
        )
      ]
    });
  }
}

/**
 * a fresh Draugar Lord that will not come back again, for the player whose space it is on
 */
const rise = async (card: MinionCard, space: BoardSpace) => {
  const risen = await space.player.generateCard<MinionCard>(
    draugarLord.id,
    card.isFoil,
    card.foilEffectId
  );
  await risen.modifiers.remove(ENTOMB_ID);
  await risen.playImmediatelyAt(space, { shouldExhaust: false });
};

export const draugarLord: MinionBlueprint = {
  id: 'draugar-lord',
  name: 'Draugar Lord',
  description: dedent /*html*/ `
  <rt-trigger>On Destroyed</rt-trigger> Summon an <rt-card>Ice Barrier</rt-card> where I died. When it is destroyed, summon a copy of me without this effect in its place.
  `,
  dynamicDescription(_game, card) {
    return card.modifiers.has(ENTOMB_ID) ? (this.description as string) : '';
  },
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/draugar-lord'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_f6_draugarlord_attack_swing_',
    dealDamage: 'sfx_f6_draugarlord_attack_impact_',
    takeDamage: 'sfx_f6_draugarlord_hit',
    death: 'sfx_f6_draugarlord_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 6,
  manaSupply: 2,
  level: 4,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 5,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new ReplaceOnDestroyedModifier(ENTOMB_ID, game, card, card, {
        name: KEYWORDS.ON_DESTROYED.name,
        description: KEYWORDS.ON_DESTROYED.description,
        async replace(space) {
          const tomb = await summonWall(card, iceBarrier, space);
          await tomb?.modifiers.add(
            new ReplaceOnDestroyedModifier('draugar-lord-tomb', game, card, tomb, {
              name: 'Draugar Lord',
              description: 'On Destroyed: summon a Draugar Lord in its place.',
              replace: tombSpace => rise(card, tombSpace)
            })
          );
        }
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
