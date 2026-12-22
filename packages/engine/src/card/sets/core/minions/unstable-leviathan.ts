import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt } from '../../../card-utils';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import {
  BATTLEFIELD_ZONES,
  evaluateAoeDamage,
  evaluateRecurringEffect,
  type BattlefieldZone
} from '../../../../ai/evaluation';

const CONFIG = {
  DAMAGE: 4
};

// allies and enemies alike
const getMinionsAt = (card: MinionCard, zone: string | null | undefined) =>
  [...card.player.minions, ...card.player.enemyMinions].filter(
    minion => !minion.equals(card) && minion.location === zone
  );

// the damage evaluation reads the threat of its targets: two leviathans would evaluate each other forever
let isEvaluating = false;

/**
 * what one blast is worth with the leviathan at a location: good on enemies, as bad on allies
 * nothing outside a battlefield
 */
const evaluateBlastAt = (
  game: Game,
  card: MinionCard,
  zone: string | null | undefined
) => {
  if (isEvaluating || !BATTLEFIELD_ZONES.includes(zone as BattlefieldZone)) return 0;
  const targets = getMinionsAt(card, zone);
  if (!targets.length) return 0;

  isEvaluating = true;
  try {
    return evaluateAoeDamage(
      game,
      card.player,
      () => new AbilityDamage(CONFIG.DAMAGE),
      targets
    );
  } finally {
    isEvaluating = false;
  }
};

export const unstableLeviathan: MinionBlueprint = {
  id: 'unstable-leviathan',
  name: 'Unstable Leviathan',
  description: dedent /*html*/ `
  <rt-location locations=battlefield></rt-location> <rt-timing>Start of Turn</rt-timing> Deal ${CONFIG.DAMAGE} damage to all other minions here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/unstable-leviathan'),
  sounds: {
    play: 'sfx_neutral_jaxtruesight_attack_impact',
    attack: 'sfx_f5_unstableleviathan_attack_swing',
    dealDamage: 'sfx_f5_unstableleviathan_attack_impact',
    takeDamage: 'sfx_f5_unstableleviathan_hit',
    death: 'sfx_f5_unstableleviathan_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 8,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 7,
  maxHp: 7,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('unstable-leviathan', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.TURN_START,
            async handler() {
              const targets = getMinionsAt(card, card.location);
              if (!targets.length) return;

              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: `Unstable Leviathan deals ${CONFIG.DAMAGE} damage to all other minions here.`
                })
              );
              for (const target of targets) {
                await target.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
              }
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    // a blast every turn it stays on a battlefield
    getAbilityThreat: (game, card, base) =>
      base + evaluateRecurringEffect(game, evaluateBlastAt(game, card, card.location)),
    shouldMove: (game, card, space, base) =>
      base +
      evaluateRecurringEffect(game, evaluateBlastAt(game, card, space.position.zone)) -
      evaluateRecurringEffect(game, evaluateBlastAt(game, card, card.location))
  })
};
