import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import { isDefined } from '@game/shared';
import type { MinionBlueprint } from '../../../card-blueprint';
import { battlefieldTargetingRules, defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { onEnterTrait } from '../../../../ai/minion-traits';
import { evaluateCardsGained } from '../../../../ai/evaluation';

export const cryptographer: MinionBlueprint = {
  id: 'cryptographer',
  name: 'Cryptographer',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Destroy an enemy Secret. If there are none, draw a card.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/cryptographer'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_neutral_alcuinloremaster_attack_swing',
    dealDamage: 'sfx_neutral_alcuinloremaster_attack_impact',
    takeDamage: 'sfx_neutral_alcuinloremaster_hit',
    death: 'sfx_neutral_alcuinloremaster_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 2,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const enemySide = card.player.opponent.boardSide;
          const secrets = [
            enemySide.leftBattlefield.secretCard,
            enemySide.rightBattlefield.secretCard
          ].filter(isDefined);

          if (secrets.length === 0) {
            await card.player.cardManager.draw(1);
            return;
          }

          let secret = secrets[0];
          if (secrets.length > 1) {
            // one Secret per battlefield: the player picks the battlefield
            const result = await battlefieldTargetingRules.getTargets({
              game,
              card,
              label: 'Select a battlefield to destroy the enemy Secret there',
              timeoutFallback: [],
              aiHints: { shouldPick: () => 1 }
            });
            const location = result.cancelled ? null : result.result.cards[0];
            secret =
              secrets.find(candidate => candidate.location === location?.location) ??
              secret;
          }

          await secret.destroy(card);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEnterTrait((game, card) => evaluateCardsGained(card.player, card.player))
  )
};
