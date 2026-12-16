import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';

export const sunSeer: MinionBlueprint = {
  id: 'sun-seer',
  name: 'Sun Seer',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Look at your next Location. You may put it at the bottom of your Location deck.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/sun-seer'),
  sounds: {
    play: 'sfx_unit_deploy_2',
    attack: 'sfx_neutral_sunseer_attack_swing',
    dealDamage: 'sfx_neutral_sunseer_attack_impact',
    takeDamage: 'sfx_neutral_sunseer_hit',
    death: 'sfx_neutral_sunseer_death'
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
          const locationDeck = card.player.cardManager.locationDeck;
          const [next] = locationDeck.peek(1);
          if (!next) return;

          const result = await game.interaction.rearrangeCards<{
            top: AnyCard[];
            bottom: AnyCard[];
          }>({
            player: card.player,
            source: card,
            canCancel: false,
            label: 'Keep your next Location on top, or put it at the bottom',
            buckets: [
              { id: 'top', label: 'Top', cards: [next] },
              { id: 'bottom', label: 'Bottom', cards: [] }
            ]
          });
          if (result.cancelled) return;

          if (result.result.bottom.some(location => location.equals(next))) {
            locationDeck.pluck(next);
            locationDeck.addToBottom(next);
          }
        }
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
