import { assert, type IndexedRecord } from '@game/shared';
import type { Player } from '../player/player.entity';
import { System } from '../system';
import type { AnyCard, CardOptions } from './entities/card.entity';
import type {
  CardBlueprint,
  MinionBlueprint,
  SpellBlueprint,
  ArtifactBlueprint,
  LocationBlueprint,
  SecretBlueprint
} from './card-blueprint';
import { SpellCard } from './entities/spell.entity';
import { MinionCard } from './entities/minion.entity';
import { match } from 'ts-pattern';
import {
  CARD_KINDS,
  CARD_LOCATIONS,
  type CardKind,
  type CardLocation
} from './card.enums';
import { GAME_EVENTS } from '../game/game.events';
import { ArtifactCard } from './entities/artifact.entity';
import { LocationCard } from './entities/location.entity';
import { SecretCard } from './entities/secret.entity';

export type CardSystemOptions = {
  cardPool: IndexedRecord<CardBlueprint, 'id'>;
};
export class CardSystem extends System<CardSystemOptions> {
  private cardMap = new Map<string, AnyCard>();

  private cardPool!: IndexedRecord<CardBlueprint, 'id'>;

  private cardsPlayed: AnyCard[] = [];

  private nextId = 0;

  initialize(options: CardSystemOptions) {
    this.cardPool = options.cardPool;

    this.game.on(GAME_EVENTS.CARD_AFTER_PLAY, event => {
      this.cardsPlayed.unshift(event.data.card);
    });
  }

  shutdown() {}

  getBlueprint(id: string) {
    const card = this.cardPool[id];
    assert(card, `Card with id ${id} not found in card pool`);
    return card;
  }

  getBlueprints<T extends CardBlueprint>(
    predicate: (blueprint: CardBlueprint) => blueprint is T
  ): T[] {
    return Object.values(this.cardPool).filter(predicate);
  }

  getCardById<T extends AnyCard = AnyCard>(id: string) {
    return this.cardMap.get(id) as T | undefined;
  }

  getAllCardsInLocation(locations: CardLocation[]) {
    return this.cards.filter(card => {
      if (!card.location) return false;
      return locations.includes(card.location);
    });
  }

  getAllCardsInPlay() {
    return this.getAllCardsInLocation([
      CARD_LOCATIONS.BASE,
      CARD_LOCATIONS.LEFT_BATTLEFIELD,
      CARD_LOCATIONS.RIGHT_BATTLEFIELD
    ]);
  }

  get cards() {
    return [...this.cardMap.values()];
  }

  async addCard<T extends AnyCard>(
    player: Player,
    blueprintId: string,
    isFoil: boolean,
    foilEffectId?: string | null
  ): Promise<T> {
    const blueprint = this.getBlueprint(blueprintId);
    const id = `${blueprintId}-${this.nextId++}`;

    const card = match(blueprint.kind as CardKind)
      .with(
        CARD_KINDS.SPELL,
        () =>
          new SpellCard(this.game, player, {
            id,
            blueprint,
            isFoil,
            foilEffectId
          } as CardOptions<SpellBlueprint>)
      )
      .with(
        CARD_KINDS.MINION,
        () =>
          new MinionCard(this.game, player, {
            id,
            blueprint,
            isFoil,
            foilEffectId
          } as CardOptions<MinionBlueprint>)
      )
      .with(
        CARD_KINDS.ARTIFACT,
        () =>
          new ArtifactCard(this.game, player, {
            id,
            blueprint,
            isFoil,
            foilEffectId
          } as CardOptions<ArtifactBlueprint>)
      )
      .with(
        CARD_KINDS.LOCATION,
        () =>
          new LocationCard(this.game, player, {
            id,
            blueprint,
            isFoil,
            foilEffectId
          } as CardOptions<LocationBlueprint>)
      )
      .with(
        CARD_KINDS.SECRET,
        () =>
          new SecretCard(this.game, player, {
            id,
            blueprint,
            isFoil,
            foilEffectId
          } as CardOptions<SecretBlueprint<any>>)
      )
      .exhaustive();
    await card.init();

    this.cardMap.set(card.id, card);
    return card as any;
  }

  getLastPlayedCard<T extends AnyCard = AnyCard>(
    predicate: (card: AnyCard) => boolean
  ): T | undefined {
    const card = this.cardsPlayed.find(predicate);
    if (!card) return undefined;
    return card as T;
  }
}
