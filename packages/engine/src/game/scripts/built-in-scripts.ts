import { z } from 'zod';
import { defineScript, type GameScriptRegistry } from './game-script';
import type { Game } from '../game';
import { InvalidScriptArgsError } from '../../input/input-errors';
import { CARD_KINDS, CARD_LOCATIONS, type CardKind } from '../../card/card.enums';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { SecretCard } from '../../card/entities/secret.entity';
import type { ArtifactCard } from '../../card/entities/artifact.entity';
import type { LocationCard } from '../../card/entities/location.entity';
import { isMinion } from '../../card/card-utils';
import { UnpreventableDamage } from '../../utils/damage';
import { swapBattlefieldEffects } from '../../modifier/modifiers/battlefield-effect.modifier';

// Argument checks run before any change, so a bad call is rejected without touching the game.

const getPlayer = (game: Game, playerId: string) => {
  const player = game.playerSystem.getPlayerById(playerId);
  if (!player) throw new InvalidScriptArgsError(`unknown player ${playerId}`);
  return player;
};

const getOwnEmptySpace = (game: Game, playerId: string, spaceId: string) => {
  const space = game.boardSystem.getBoardSpaceById(spaceId);
  if (!space) throw new InvalidScriptArgsError(`unknown board space ${spaceId}`);
  if (space.position.playerId !== playerId) {
    throw new InvalidScriptArgsError(`board space ${spaceId} is not ${playerId}'s`);
  }
  if (space.isOccupied) {
    throw new InvalidScriptArgsError(`board space ${spaceId} is occupied`);
  }
  return space;
};

const getCard = (game: Game, cardId: string) => {
  const card = game.cardSystem.getCardById(cardId);
  if (!card) throw new InvalidScriptArgsError(`unknown card ${cardId}`);
  return card;
};

const battlefieldZoneSchema = z.enum([
  CARD_LOCATIONS.LEFT_BATTLEFIELD,
  CARD_LOCATIONS.RIGHT_BATTLEFIELD
]);

const getBattlefield = (
  game: Game,
  playerId: string,
  zone: z.infer<typeof battlefieldZoneSchema>
) => {
  const { boardSide } = getPlayer(game, playerId);
  return zone === CARD_LOCATIONS.LEFT_BATTLEFIELD
    ? boardSide.leftBattlefield
    : boardSide.rightBattlefield;
};

const generateCard = <T extends AnyCard>(
  game: Game,
  args: { playerId: string; blueprintId: string; isFoil: boolean },
  kind?: CardKind
) => {
  const player = getPlayer(game, args.playerId);
  const blueprint = game.cardPool[args.blueprintId];
  if (!blueprint) throw new InvalidScriptArgsError(`unknown card ${args.blueprintId}`);
  if (kind && blueprint.kind !== kind) {
    throw new InvalidScriptArgsError(`${args.blueprintId} is not a ${kind}`);
  }
  return player.generateCard<T>(args.blueprintId, args.isFoil);
};

const cardSchema = z.object({ cardId: z.string() });

const playerAmountSchema = z.object({
  playerId: z.string(),
  amount: z.number().int().nonnegative()
});

const generateCardSchema = z.object({
  playerId: z.string(),
  blueprintId: z.string(),
  isFoil: z.boolean().default(false)
});

/** Scripts every game knows, shared by tutorials, puzzles and the sandbox. */
export const BUILT_IN_SCRIPTS = {
  addCardToHand: defineScript(generateCardSchema, async (game, args) => {
    const card = await generateCard(game, args);
    await card.addToHand();
  }),

  addCardToDeck: defineScript(
    generateCardSchema.extend({ position: z.enum(['top', 'bottom']) }),
    async (game, args) => {
      const card = await generateCard(game, args);
      if (args.position === 'top') {
        await card.sendToTopOfDeck();
      } else {
        await card.sendToBottomOfDeck();
      }
    }
  ),

  addCardToReserve: defineScript(generateCardSchema, async (game, args) => {
    const card = await generateCard(game, args);
    await card.addToReserve();
  }),

  addCardToDiscardPile: defineScript(generateCardSchema, async (game, args) => {
    const card = await generateCard(game, args);
    await card.sendToDiscardPile();
  }),

  drawCards: defineScript(playerAmountSchema, async (game, args) => {
    await getPlayer(game, args.playerId).cardManager.draw(args.amount);
  }),

  // summons through playImmediatelyAt, so the minion's summon effects run
  summonMinion: defineScript(
    generateCardSchema.extend({ spaceId: z.string(), exhausted: z.boolean() }),
    async (game, args) => {
      const space = getOwnEmptySpace(game, args.playerId, args.spaceId);
      const card = await generateCard<MinionCard>(game, args, CARD_KINDS.MINION);
      await card.playImmediatelyAt(space, { shouldExhaust: false });
      if (args.exhausted) await card.exhaust();
    }
  ),

  // the Secret has no targets, so it suits Secrets that don't use any
  placeSecret: defineScript(
    generateCardSchema.extend({ zone: battlefieldZoneSchema }),
    async (game, args) => {
      const battlefield = getBattlefield(game, args.playerId, args.zone);
      if (battlefield.secretCard) {
        throw new InvalidScriptArgsError(`${args.zone} already has a Secret`);
      }
      const card = await generateCard<SecretCard>(game, args, CARD_KINDS.SECRET);
      await card.playImmediatelyAt(battlefield, { cards: [], spaces: [], effect: null });
    }
  ),

  // the new Location belongs to the owner of the one it replaces: the rotation relies on each player having one.
  // The replaced one goes to the bottom of its owner's location deck, like a Location that rotates out
  setLocation: defineScript(
    generateCardSchema.omit({ playerId: true }).extend({ zone: battlefieldZoneSchema }),
    async (game, args) => {
      const replaced = getBattlefield(
        game,
        game.playerSystem.player1.id,
        args.zone
      ).sharedLocationCard;
      if (!replaced) throw new InvalidScriptArgsError(`${args.zone} has no Location`);

      const { player } = replaced;
      const location = await generateCard<LocationCard>(
        game,
        { ...args, playerId: player.id },
        CARD_KINDS.LOCATION
      );
      replaced.removeFromCurrentLocation();
      player.cardManager.locationDeck.addToBottom(replaced);
      getBattlefield(game, player.id, args.zone).locationCard = location;
      // the effects given to the battlefield stay there
      await swapBattlefieldEffects(replaced, location);
      await location.play();
    }
  ),

  // unpreventable, so the minion loses exactly that much HP; it dies at 0 HP
  dealDamage: defineScript(
    z.object({ cardId: z.string(), amount: z.number().int().positive() }),
    async (game, args) => {
      const card = getCard(game, args.cardId);
      if (!isMinion(card) || !card.isOnBoard) {
        throw new InvalidScriptArgsError(`${args.cardId} is not a minion on the board`);
      }
      await card.takeDamage(card, new UnpreventableDamage(args.amount));
    }
  ),

  exhaustCard: defineScript(cardSchema, async (game, args) => {
    await getCard(game, args.cardId).exhaust();
  }),

  readyCard: defineScript(cardSchema, async (game, args) => {
    await getCard(game, args.cardId).wakeUp();
  }),

  // the setters below fire no gain or lose events, so no card reacts to the setup
  setInfluence: defineScript(
    z.object({
      playerId: z.string(),
      zone: battlefieldZoneSchema,
      amount: z.number().int().nonnegative()
    }),
    (game, args) => {
      getBattlefield(game, args.playerId, args.zone).setScore(args.amount);
    }
  ),

  setVictoryPoints: defineScript(playerAmountSchema, (game, args) => {
    getPlayer(game, args.playerId).setVictoryPoints(args.amount);
  }),

  setMana: defineScript(playerAmountSchema, (game, args) => {
    getPlayer(game, args.playerId).manaManager.set(args.amount);
  }),

  // back to the mana of the start of the turn (mana is a snapshot, see ADR-0001);
  // gains the missing mana, so cards that react to mana gains do
  refillMana: defineScript(z.object({ playerId: z.string() }), async (game, args) => {
    const player = getPlayer(game, args.playerId);
    await player.gainMana(Math.max(0, player.maxMana - player.mana));
  }),

  equipArtifact: defineScript(
    generateCardSchema.extend({ spaceId: z.string() }),
    async (game, args) => {
      const space = getOwnEmptySpace(game, args.playerId, args.spaceId);
      if (space.position.zone !== CARD_LOCATIONS.BASE) {
        throw new InvalidScriptArgsError(`Artifacts are equipped in the Base`);
      }
      const card = await generateCard<ArtifactCard>(game, args, CARD_KINDS.ARTIFACT);
      await card.playImmediatelyAt(space);
    }
  )
} satisfies GameScriptRegistry;
