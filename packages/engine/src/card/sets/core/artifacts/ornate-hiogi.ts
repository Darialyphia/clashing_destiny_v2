import dedent from 'dedent';
import type { ArtifactBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isSpell } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { ArtifactCard } from '../../../entities/artifact.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { artifactPersona } from '../../../../ai/artifact-personas';
import { evaluateCardsGained } from '../../../../ai/evaluation';

const CONFIG = {
  CARDS_RESERVED: 1,
  DURABILITY_LOSS: 1
};

export const ornateHiogi: ArtifactBlueprint = {
  id: 'ornate-hiogi',
  name: 'Ornate Hiogi',
  description: dedent /*html*/ `
  <rt-timing>Once per turn</rt-timing> When you play a Spell, <rt-keyword>Reserve</rt-keyword> a card and this loses ${CONFIG.DURABILITY_LOSS} durability.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/ornate-hiogi'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  durability: 3,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [],
  canPlay: () => true,
  async onInit(game, card) {
    await card.modifiers.add(
      new Modifier<ArtifactCard>('ornate-hiogi-spellwatch', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_PLAY,
            frequencyPerGameTurn: 1,
            filter: event =>
              card.isOnBoard &&
              isSpell(event.data.card) &&
              event.data.card.player.equals(card.player),
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Ornate Hiogi reserves a card.'
                })
              );
              await card.player.cardManager.drawIntoReserve(CONFIG.CARDS_RESERVED);
              await card.loseDurability(CONFIG.DURABILITY_LOSS);
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  // a card for each spell in hand, as long as it lasts
  aiHints: artifactPersona((game, card) => {
    const spells = card.player.cardManager.hand.filter(isSpell).length;
    const triggers = Math.min(
      spells,
      Math.floor(card.remainingDurability / CONFIG.DURABILITY_LOSS)
    );
    return evaluateCardsGained(
      card.player,
      card.player,
      triggers * CONFIG.CARDS_RESERVED
    );
  })
};
