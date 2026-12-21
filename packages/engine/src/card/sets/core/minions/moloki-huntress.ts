import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { KEYWORDS } from '../../../card-keywords';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { KeywordModifierMixin } from '../../../../modifier/mixins/keyword.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { onDestroyedEvaluation } from '../../../../ai/minion-traits';
import {
  evaluateCommandmentGain,
  fromPerspectiveOf,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { egg } from './egg';

const CONFIG = {
  INFLUENCE_GAINED: 1
};

/**
 * what the Huntress gives an Egg: gaining influence where it is destroyed
 * not unique: each Huntress gives it once more
 */
const eggInfluenceModifier = (game: Game, card: MinionCard, target: MinionCard) =>
  new Modifier<MinionCard>('moloki-huntress-egg', game, card, {
    name: 'Moloki Huntress',
    description: `On Destroyed: gain ${CONFIG.INFLUENCE_GAINED} influence here.`,
    isUnique: false,
    mixins: [
      new KeywordModifierMixin(game, KEYWORDS.ON_DESTROYED),
      // before it leaves the board: where it dies is still known
      new GameEventModifierMixin(game, {
        eventName: GAME_EVENTS.CARD_BEFORE_DESTROY,
        filter: event => event.data.card.equals(target),
        async handler() {
          const { battlefield } = target;
          if (!battlefield) return;

          await game.emit(
            GAME_EVENTS.CARD_EFFECT_TRIGGERED,
            new CardEffectTriggeredEvent({
              card,
              message: `The Egg gains ${CONFIG.INFLUENCE_GAINED} influence as it is destroyed.`
            })
          );
          await battlefield.gainScore(CONFIG.INFLUENCE_GAINED);
        }
      }),
      // destroying it hands its owner the influence
      onDestroyedEvaluation(game, target, player => {
        if (!target.isOnBattlefield) return 0;
        const zone = target.location as BattlefieldZone;
        return fromPerspectiveOf(
          target.player,
          player,
          evaluateCommandmentGain(game, target.player, zone, CONFIG.INFLUENCE_GAINED)
        );
      })
    ]
  });

export const molokiHuntress: MinionBlueprint = {
  id: 'moloki-huntress',
  name: 'Moloki Huntress',
  description: dedent /*html*/ `
  Your eggs have: 
  "<rt-trigger>On Destroyed</rt-trigger> Gain ${CONFIG.INFLUENCE_GAINED} influence here."
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/moloki-huntress'),
  sounds: {
    play: 'sfx_spell_diretidefrenzy',
    attack: 'sfx_f2_celestialphantom_death',
    dealDamage: 'sfx_f6_waterelemental_attack_impact',
    takeDamage: 'sfx_f6_waterelemental_hit',
    death: 'sfx_neutral_spiritscribe_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 5,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('moloki-huntress', game, card, {
        mixins: [
          new CardAuraModifierMixin<MinionCard>(game, card, {
            isElligible: candidate =>
              isMinion(candidate) &&
              candidate.isAlly(card) &&
              candidate.blueprintId === egg.id &&
              candidate.isOnBoard,
            getModifiers: candidate => [eggInfluenceModifier(game, card, candidate)]
          })
        ]
      })
    );
  },
  async onPlay() {},
  // destroying its Eggs is evaluated with the influence they give
  aiHints: defaultAIMinion
};
