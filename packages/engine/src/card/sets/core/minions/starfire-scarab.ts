import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import {
  CARD_SETS,
  CARD_KINDS,
  CARD_LOCATIONS,
  RARITIES,
  CARD_SPEED
} from '../../../card.enums';
import { Modifier } from '../../../../modifier/modifier.entity';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { AirdropModifier } from '../../../../modifier/modifiers/airdrop.modifier';
import { OnKillModifier } from '../../../../modifier/modifiers/on-kill.modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { onKillTrait } from '../../../../ai/minion-traits';
import { evaluateCardsGained } from '../../../../ai/evaluation';

const CONFIG = {
  CARDS_DRAWN: 1
};

export const starfireScarab: MinionBlueprint = {
  id: 'starfire-scarab',
  name: 'Starfire Scarab',
  description: dedent /*html*/ `
  <rt-keyword>Airdrop</rt-keyword>.
  Enemies here cannot move to base.
  <rt-trigger>On Kill</rt-trigger> Draw a card.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/starfire-scarab'),
  sounds: {
    play: 'sfx_spell_ghostlightning',
    attack: 'sfx_spell_blaststarfire',
    dealDamage: 'sfx_neutral_hailstonehowler_impact',
    takeDamage: 'sfx_neutral_hailstonehowler_hit',
    death: 'sfx_neutral_hailstonehowler_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 6,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 6,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new AirdropModifier(game, card));

    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('starfire-scarab-aura', game, card, {
        mixins: [
          new CardAuraModifierMixin(game, card, {
            isElligible(candidate) {
              return (
                isMinion(candidate) &&
                candidate.isEnemy(card) &&
                candidate.isOnBattlefield &&
                card.isOnBattlefield &&
                candidate.location === card.location
              );
            },
            getModifiers() {
              return [
                new Modifier<MinionCard>('starfire-scarab-trapped', game, card, {
                  name: 'Trapped',
                  description: 'Cannot move to base.',
                  mixins: [
                    new MinionInterceptorModifierMixin(game, {
                      key: 'canMoveToZone',
                      interceptor: (value, { zone }) =>
                        zone === CARD_LOCATIONS.BASE ? false : value
                    })
                  ]
                })
              ];
            }
          })
        ]
      })
    );

    await card.modifiers.add(
      new OnKillModifier(game, card, {
        async handler() {
          await game.emit(
            GAME_EVENTS.CARD_EFFECT_TRIGGERED,
            new CardEffectTriggeredEvent({
              card,
              message: 'Starfire Scarab draws a card.'
            })
          );
          await card.player.cardManager.draw(CONFIG.CARDS_DRAWN);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onKillTrait((game, card) =>
      evaluateCardsGained(card.player, card.player, CONFIG.CARDS_DRAWN)
    )
  )
};
