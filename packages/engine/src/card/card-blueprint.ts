import type { Game } from '../game/game';
import type {
  CARD_KINDS,
  CardKind,
  CardSetId,
  Rarity,
  Tag,
  CardSpeed
} from './card.enums';
import { type AnyCard } from './entities/card.entity';
import type { MinionCard } from './entities/minion.entity';
import type { SpellCard } from './entities/spell.entity';
import type { Ability, AbilityOwner } from './entities/ability.entity';
import type { Battlefield } from '../board/battlefield';
import type { InteractionResult } from '../game/systems/game-interaction.system';
import type { ArtifactCard } from './entities/artifact.entity';
import type { BoardSpace } from '../board/board-space.entity';
import type { LocationCard } from './entities/location.entity';
import type { Effect } from '../game/effect-chain';
import type { VFXSequence } from '../game/systems/vfx.system';
import type { Nullable } from '@game/shared';
import type { GameEventMap } from '../game/game.events';
import type { EventMapWithStarEvent } from '../utils/typed-emitter';
import type { SecretCard } from './entities/secret.entity';
import type { FactionId } from './factions/factions';

export type CardArt = {
  foil: {
    sheen?: boolean;
    oil?: boolean;
    gradient?: boolean;
    lightGradient?: boolean;
    scanlines?: boolean;
    goldenGlare?: boolean;
    glitter?: boolean;
    foilLayer?: boolean;
    noBackground?: boolean;
    noFrame?: boolean;
    brightShine?: boolean;
    auroraBorder?: boolean;
    crt?: boolean;
    rain?: boolean;
    starField?: boolean;
    emboss?: boolean;
    blueSpark?: boolean;
    crystal?: boolean;
    /** cuts the diamonds behind the sprite in crystal, when `crystal` is on */
    crystalDiamonds?: boolean;
    /** makes lightning turn around the sprite, when `crystal` is on */
    crystalLightning?: boolean;
    /** how fast it spins: 2 is twice as fast */
    crystalLightningSpeed?: number;
    /** how far from the sprite it is, in art pixels */
    crystalLightningDistance?: number;
    /** makes the sprite burn, when `crystal` is on */
    crystalFlames?: boolean;
    /**
     * opens a black hole behind the sprite, when `crystal` is on: its disk turns around the sprite,
     * and the card bends around it
     */
    crystalSingularity?: boolean;
  };
  sprite: string;
  bg?: string;
  main: string;
  foilBg?: string;
  foilMain?: string;
  isFullArt: boolean;
};

/**
 * The sounds of a card: file names in the client's `assets/sfx` folder, without their extension.
 * A missing sound means that the card has no specific one for that event.
 */
export type CardSounds = {
  play?: string;
};

export type MinionSounds = CardSounds & {
  attack?: string;
  dealDamage?: string;
  takeDamage?: string;
  death?: string;
};

// fields shared by every card that goes in the main deck (minions, spells, artifacts, secrets)
export type LeveledCardBlueprint = {
  // player level required to play the card
  level: number;
  // experience gained when banishing the card from the supply
  exp: number;
  // decks can only contain cards of their faction, or Neutral ones
  factionId: FactionId;
};

export type CardBlueprintBase = {
  id: string;
  name: string;
  description: string | (() => string);
  dynamicDescription?: (game: Game, card: AnyCard) => string;
  setId: CardSetId;
  rarity: Rarity;
  art: Record<string, CardArt>;
  collectable: boolean;
  unique?: boolean;
  speed: CardSpeed;
  // eslint-disable-next-line @typescript-eslint/ban-types
  tags: (Tag | (string & {}))[];
  shouldHideTargetArrows?: boolean;
};

export type AbilityBlueprint<TCard extends AbilityOwner, TCardTarget extends AnyCard> = {
  id: string;
  manaCost: number;
  description: string;
  dynamicDescription?: (game: Game, card: TCard) => string;
  label: string;
  isHiddenOnCard?: boolean;
  shouldExhaust?: boolean;
  // its player keeps the initiative after using it: say so in the description with the Instant keyword
  isInstant?: boolean;
  canUseWhileExhausted?: boolean;
  shouldHideTargetArrows?: boolean;
  getTargets: (
    game: Game,
    card: TCard
  ) => Promise<InteractionResult<Targets<TCardTarget>>>;
  canUse(game: Game, card: TCard): boolean;
  onResolve(
    game: Game,
    card: TCard,
    targets: Targets<TCardTarget>,
    ability: Ability<TCard>
  ): Promise<void>;
  aiHints: {
    shouldUse: (game: Game, card: TCard) => number;
  };
};
export const defineAbility = <TCard extends AbilityOwner, TCardTarget extends AnyCard>(
  bp: AbilityBlueprint<TCard, TCardTarget>
): AbilityBlueprint<TCard, TCardTarget> => bp;

export type AnyAbility = AbilityBlueprint<AbilityOwner, AnyCard>;

export type SerializedAbility = {
  id: string;
  entityType: 'ability';
  abilityId: string;
  canUse: boolean;
  label: string;
  manaCost: number;
  description: string;
  targets: SerializedTargets | null;
  isHiddenOnCard: boolean;
  shouldExhaust: boolean;
  unusableReason: string | null;
};

export type Targets<TCard extends AnyCard = AnyCard> = {
  cards: TCard[];
  spaces: BoardSpace[];
  effect: Nullable<Effect>;
};
export type SerializedTargets = {
  cards: string[];
  spaces: string[];
  effect: string | null;
};

export const serializeTargets = (targets: Targets): SerializedTargets => {
  return {
    cards: targets.cards.map(card => card.id),
    spaces: targets.spaces.map(space => space.id),
    effect: targets.effect ? targets.effect.id : null
  };
};

export type MinionBlueprint = CardBlueprintBase &
  LeveledCardBlueprint & {
    kind: Extract<CardKind, typeof CARD_KINDS.MINION>;
    sounds?: MinionSounds;
    manaCost: number;
    manaSupply: number;
    maxHp: number;
    atk: number;
    commandment: number;
    abilities: AbilityBlueprint<MinionCard, AnyCard>[];
    canPlay: (game: Game, card: MinionCard) => boolean;
    onInit: (game: Game, card: MinionCard) => Promise<void>;
    onPlay: (game: Game, card: MinionCard) => Promise<void>;
    aiHints: {
      shouldPlay: (game: Game, card: MinionCard) => number;
      shouldMove: (game: Game, card: MinionCard, space: BoardSpace) => number;
      shouldAttack: (game: Game, card: MinionCard, target: MinionCard) => number;
      shouldScore: (game: Game, card: MinionCard) => number;
      // what the minion's abilities threaten while it stays on the board, on top of its stats: see evaluateMinionThreatOnBoard
      // never evaluate the minion's own threat from it
      getAbilityThreat: (game: Game, card: MinionCard) => number;
      // the worth of summoning the minion at a space rather than another, used to choose where to play it
      shouldSummonAt: (game: Game, card: MinionCard, space: BoardSpace) => number;
      // when to play the minion among the cards played this turn: see PLAY_TIMING
      getPlayTiming: (game: Game, card: MinionCard) => number;
    };
  };

export type SpellBlueprint<T extends AnyCard = AnyCard> = CardBlueprintBase &
  LeveledCardBlueprint & {
    kind: Extract<CardKind, typeof CARD_KINDS.SPELL>;
    sounds?: CardSounds;
    // a puff of smoke when it has none. Only reads the game: see VFXSystem
    fx?: {
      // right before onPlay
      play: (game: Game, card: SpellCard, targets: Targets<T>) => VFXSequence;
    };
    manaCost: number;
    manaSupply: number;
    speed: CardSpeed;
    onInit: (game: Game, card: SpellCard) => Promise<void>;
    onPlay: (game: Game, card: SpellCard, targets: Targets<T>) => Promise<void>;
    canPlay: (game: Game, card: SpellCard) => boolean;
    getTargets: (game: Game, card: SpellCard) => Promise<InteractionResult<Targets<T>>>;
    aiHints: {
      shouldPlay: (game: Game, card: SpellCard) => number;
    };
  };

export type ArtifactBlueprint = CardBlueprintBase &
  LeveledCardBlueprint & {
    manaCost: number;
    manaSupply: number;
    kind: Extract<CardKind, typeof CARD_KINDS.ARTIFACT>;
    sounds?: CardSounds;
    durability: number;
    abilities: AbilityBlueprint<ArtifactCard, AnyCard>[];
    onInit: (game: Game, card: ArtifactCard) => Promise<void>;
    canPlay: (game: Game, card: ArtifactCard) => boolean;
    onPlay: (game: Game, card: ArtifactCard) => Promise<void>;
    aiHints: {
      shouldPlay: (game: Game, card: ArtifactCard) => number;
    };
  };

export type LocationBlueprint = CardBlueprintBase & {
  kind: Extract<CardKind, typeof CARD_KINDS.LOCATION>;
  onInit: (game: Game, card: LocationCard) => Promise<void>;
  onPlay: (game: Game, card: LocationCard) => Promise<void>;
};

export type SecretBlueprint<
  TEvent extends keyof EventMapWithStarEvent<GameEventMap>,
  T extends AnyCard = AnyCard
> = CardBlueprintBase &
  LeveledCardBlueprint & {
    kind: Extract<CardKind, typeof CARD_KINDS.SECRET>;
    sounds?: CardSounds;
    // a puff of smoke when it has none. Only reads the game: see VFXSystem
    fx?: {
      // right before onTrigger
      trigger: (
        game: Game,
        card: SecretCard,
        event: EventMapWithStarEvent<GameEventMap>[TEvent]
      ) => VFXSequence;
    };
    manaCost: number;
    manaSupply: number;
    onInit: (game: Game, card: SecretCard) => Promise<void>;
    onTrigger: (
      game: Game,
      card: SecretCard,
      event: EventMapWithStarEvent<GameEventMap>[TEvent],
      targets: Targets<T>
    ) => Promise<void>;
    canPlay: (game: Game, card: SecretCard) => boolean;
    getTargets: (game: Game, card: SecretCard) => Promise<InteractionResult<Targets<T>>>;
    trigger: {
      eventName: TEvent;
      filter: (
        game: Game,
        card: SecretCard,
        event: EventMapWithStarEvent<GameEventMap>[TEvent]
      ) => boolean;
    };
    aiHints: {
      shouldPlay: (game: Game, card: SecretCard) => number;
      // the worth of setting the secret at a battlefield, used to choose where to play it
      shouldPlaceAt: (game: Game, card: SecretCard, zone: Battlefield['zone']) => number;
    };
  };

export const defineSecretBlueprint = <
  TEvent extends keyof EventMapWithStarEvent<GameEventMap>
>(
  blueprint: SecretBlueprint<TEvent, AnyCard>
) => blueprint;

export type CardBlueprint =
  | SpellBlueprint<any>
  | MinionBlueprint
  | ArtifactBlueprint
  | LocationBlueprint
  | SecretBlueprint<any, any>;
