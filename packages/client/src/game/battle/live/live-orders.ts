import type { BoardSpaceViewModel } from '@game/engine/src/client/view-models/board-space.model';
import { usePlaySound } from '@/shared/composables/useSoundEffect';
import { isDefined } from '@game/shared';
import { occupantAt, scoreId, spaceAt } from '../battle';
import type { Abilities } from '../useAbilities';
import { useRefusal } from '../useDrag';
import type { OrderKind, OrderSource } from '../useUnitOrders';
import { abilitiesOfCard } from './live-face';
import type { LiveGame } from './live-game';

/** What the player can do with the cards that they have on the board. */
export const makeLiveOrders = (
  game: LiveGame,
  whyWait: () => string | null
): OrderSource => {
  const { battle, client, find, playerId } = game;
  const cardAt = (spaceId: string) =>
    find.value.card(occupantAt(battle.value, spaceId)?.id);
  const idsOf = (data: object, key: string) =>
    (data as Record<string, string[] | undefined>)[key] ?? [];

  const ordersOf = (spaceId: string) => {
    const orders = new Map<string, OrderKind>();
    const card = cardAt(spaceId);
    if (!card) return orders;
    const data = card.serialize();
    if (card.canMove) {
      for (const id of idsOf(data, 'potentialMoveTargets')) {
        orders.set(id, 'move');
      }
    }
    for (const id of idsOf(data, 'potentialAttackTargets')) {
      const place = game.placeOf(id);
      if (place) orders.set(place, 'attack');
    }
    const field = spaceAt(battle.value, spaceId)?.field;
    if (card.canScore && field) orders.set(scoreId(field), 'score');
    return orders;
  };

  return {
    ordersOf,
    whyNot: ({ id, occupant }) => {
      if (!occupant) return null;
      const reason = whyWait();
      if (reason) return reason;
      if (ordersOf(id).size) return null;
      if (occupant.kind === 'ARTIFACT') return "Artifacts can't move or attack";
      return occupant.isExhausted
        ? 'This minion is exhausted'
        : "This minion can't do anything now";
    },
    closedFieldsOf: spaceId => {
      const from = spaceAt(battle.value, spaceId)?.field;
      if (!from) return new Map();
      const orders = ordersOf(spaceId);
      return new Map(
        battle.value.fields
          .filter(({ id }) => id !== from.id)
          // an effect can let a minion go there: it was only dropped next to where it can
          .filter(
            ({ spaces }) =>
              !spaces.mine.some(({ id }) => orders.get(id) === 'move')
          )
          .map(({ id }) => [
            id,
            "Minions can't cross to the other battlefield: go back to your Base first"
          ])
      );
    },
    give: (order, fromId, toId) => {
      const cardId = occupantAt(battle.value, fromId)?.id;
      if (!cardId || whyWait()) return;
      const player = { playerId: playerId.value };
      if (order === 'score') {
        client.value.score(cardId);
      } else if (order === 'attack') {
        const targetId = occupantAt(battle.value, toId)?.id;
        if (!targetId) return;
        client.value.dispatch({
          type: 'declareAttack',
          payload: { ...player, attackerId: cardId, targetId }
        });
      } else {
        const space = find.value.space(toId) as BoardSpaceViewModel | undefined;
        if (!space) return;
        const { index, zone } = space.position;
        client.value.dispatch({
          type: 'move',
          payload: { ...player, cardId, index, zone }
        });
      }
      game.markSending();
    }
  };
};

export const makeLiveAbilities = (
  game: LiveGame,
  whyWait: () => string | null
): Abilities => {
  const { battle, client, find, playerId } = game;
  const playSound = usePlaySound();
  const { refusal, refuse } = useRefusal();
  const abilitiesAt = (spaceId: string) => {
    const card = find.value.card(occupantAt(battle.value, spaceId)?.id);
    return card ? abilitiesOfCard(card, find.value).filter(isDefined) : [];
  };

  return {
    refusal,
    abilitiesOf: spaceId =>
      abilitiesAt(spaceId).map(ability => ({
        id: ability.abilityId,
        label: ability.label,
        manaCost: ability.manaCost,
        whyNot:
          whyWait() ??
          (ability.canUse
            ? null
            : ability.unusableReason || "It can't be used now")
      })),
    use: (spaceId, abilityId) => {
      const cardId = occupantAt(battle.value, spaceId)?.id;
      const ability = abilitiesAt(spaceId).find(
        ability => ability.abilityId === abilityId
      );
      if (!cardId || !ability) return;
      const reason =
        whyWait() ??
        (ability.canUse
          ? null
          : ability.unusableReason || "It can't be used now");
      if (reason) return refuse(spaceId, reason);
      refusal.value = null;
      playSound('select');
      game.markSending();
      client.value.dispatch({
        type: 'declareUseCardAbility',
        payload: { playerId: playerId.value, cardId, abilityId }
      });
    }
  };
};
