import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { StealthModifier } from '../../../../modifier/modifiers/stealth.modifier';
import { BackstabModifier } from '../../../../modifier/modifiers/backstab.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  BACKSTAB: 3
};

export const kaleosXaan: MinionBlueprint = {
  id: 'kaleos-xaan',
  name: 'Kaleos Xaan',
  description: dedent /*html*/ `
  <rt-keyword>Stealth</rt-keyword>, <rt-keyword>Backstab ${CONFIG.BACKSTAB}</rt-keyword>.
  <rt-timing>Once per turn</rt-timing>When I backstab, ready me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/kaleos-xaan'),
  sounds: {
    play: 'sfx_unit_deploy_1',
    attack: 'sfx_f2general_attack_swing',
    dealDamage: 'sfx_f2general_attack_impact_3',
    takeDamage: 'sfx_f2general_hit_2',
    death: 'sfx_f2general_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 5,
  manaSupply: 2,
  level: 4,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new StealthModifier(game, card));
    await card.modifiers.add(
      new BackstabModifier(game, card, { amount: CONFIG.BACKSTAB })
    );

    let readiedAtTurn: number | null = null;
    const readyUp = async () => {
      if (readiedAtTurn === game.turnSystem.elapsedTurns) return;
      readiedAtTurn = game.turnSystem.elapsedTurns;
      await game.emit(
        GAME_EVENTS.CARD_EFFECT_TRIGGERED,
        new CardEffectTriggeredEvent({ card, message: 'Kaleos Xaan readies itself!' })
      );
      await card.wakeUp();
    };

    // the attacker is only exhausted once combat resolves, so readying has to wait until then
    let hasBackstabbedThisCombat = false;
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('kaleos-backstab-trigger', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.BEFORE_RESOLVE_COMBAT,
            handler() {
              hasBackstabbedThisCombat = false;
            }
          }),
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.MINION_BACKSTAB,
            filter: event => event.data.card.equals(card),
            async handler() {
              // backstabbing after combat resolved (eg. Double Attack)
              if (card.isExhausted) {
                await readyUp();
              } else {
                hasBackstabbedThisCombat = true;
              }
            }
          }),
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.AFTER_RESOLVE_COMBAT,
            async handler() {
              if (!hasBackstabbedThisCombat) return;
              hasBackstabbedThisCombat = false;
              await readyUp();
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
