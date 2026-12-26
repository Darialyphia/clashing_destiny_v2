import dedent from 'dedent';
import { stats } from '../../../../ai/ai-score';
import { BATTLEFIELD_ZONES } from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import {
  countAlliesAtRisk,
  getMinionsAt,
  onEnterTrait
} from '../../../../ai/minion-traits';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { CleaveModifier } from '../../../../modifier/modifiers/cleave.modifier';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { ProtectorModifier } from '../../../../modifier/modifiers/protector.modifier';
import { chooseOne, evaluateBestChoice, type EffectChoice } from '../../../choose-one';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  CLEAVE: 2
};

// what being able to go to the other battlefield is worth, whatever the board
const FLANKING_VALUE = stats(1);
// per ally an enemy could destroy this turn
const PROTECTOR_VALUE = stats(1.5);

const getChoices = (
  game: Game,
  card: MinionCard
): [EffectChoice, EffectChoice, EffectChoice] => {
  // the keyword is lost when it leaves the board
  // Protector is already disabled by then: it is not told that the minion left, so it cannot remove itself
  const gain = async (keyword: Modifier<MinionCard>) => {
    await card.modifiers.add(keyword);
    await card.modifiers.add(
      new Modifier<MinionCard>('freeblade-choice', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_CHANGE_LOCATION,
            filter: event => event.data.card.equals(card) && !card.isOnBoard,
            async handler(_event, modifier) {
              await keyword.removeSource(card);
              await modifier.remove();
            }
          })
        ]
      })
    );
  };

  return [
    {
      id: 'flanking',
      label: 'Flanking',
      evaluate: () => FLANKING_VALUE,
      apply: () => gain(new FlankingModifier(game, card))
    },
    {
      id: 'protector',
      label: 'Protector',
      evaluate: () => countAlliesAtRisk(card) * PROTECTOR_VALUE,
      apply: () => gain(new ProtectorModifier<MinionCard>(game, card))
    },
    {
      id: 'cleave',
      label: `Cleave ${CONFIG.CLEAVE}`,
      // it hits every enemy other than the one attacked
      evaluate: () => {
        const mostEnemies = Math.max(
          ...BATTLEFIELD_ZONES.map(
            zone => getMinionsAt(card.player.opponent, zone).length
          )
        );
        return stats(CONFIG.CLEAVE / 2) * Math.max(0, mostEnemies - 1);
      },
      apply: () => gain(new CleaveModifier(game, card, { amount: CONFIG.CLEAVE }))
    }
  ];
};

export const freeblade: MinionBlueprint = {
  id: 'freeblade',
  name: 'Freeblade',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Choose one: I gain <rt-keyword>Flanking</rt-keyword>, <rt-keyword>Protector</rt-keyword> or <rt-keyword>Cleave ${CONFIG.CLEAVE}</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/freeblade'),
  sounds: {
    play: 'sfx_spell_deathstrikeseal',
    attack: 'sfx_f2_jadeogre_attack_swing',
    dealDamage: 'sfx_f2_jadeogre_attack_impact',
    takeDamage: 'sfx_f2_jadeogre_hit',
    death: 'sfx_f2_jadeogre_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          await chooseOne({ game, card, choices: getChoices(game, card) });
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEnterTrait((game, card) => evaluateBestChoice(getChoices(game, card)))
  )
};
