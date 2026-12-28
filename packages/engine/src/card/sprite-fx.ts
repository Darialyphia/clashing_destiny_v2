import { isDefined } from '@game/shared';
import type { BoardSpace } from '../board/board-space.entity';
import type { Game } from '../game/game';
import type {
  VFXAnchor,
  VFXDistortion,
  VFXLight,
  VFXParticles,
  VFXSequence,
  VFXSprite
} from '../game/systems/vfx.system';
import type { Targets } from './card-blueprint';
import type { AnyCard } from './entities/card.entity';
import type { SecretCard } from './entities/secret.entity';
import type { SpellCard } from './entities/spell.entity';

/** In milliseconds. Early enough to not slow the game down: most animations last longer than a second. */
const DEFAULT_IMPACT = 1000;

type FxTarget = AnyCard | BoardSpace;
type SpellArgs = [game: Game, card: SpellCard, targets: Targets];
type SecretArgs<TEvent> = [game: Game, card: SecretCard, event: TEvent];

/** What is played in one place: a sprite, or an effect that has a `type`. */
type FxLayer = VFXSprite | VFXLight | VFXParticles | VFXDistortion;

/** All the layers play together. */
type SpriteFxOptions<TArgs extends unknown[]> = {
  /** played once */
  cast?: FxLayer[];
  /** where `cast` is played, the center of the board when there is nothing */
  castAt?: (...args: TArgs) => FxTarget | null | undefined;
  /** played on everything the card affects */
  applied?: FxLayer[];
  /** what `applied` is played on */
  applyTo?: (...args: TArgs) => (FxTarget | null | undefined)[];
  /** when the card does what it does, in milliseconds */
  impactAt?: number;
};

export const toAnchor = (target: FxTarget): VFXAnchor =>
  'kind' in target ? { card: target.id } : { space: target.id };

const playAt = (at: VFXAnchor, layers: FxLayer[]): VFXSequence =>
  layers.map(layer => [
    'type' in layer ? { at, ...layer } : { type: 'sprite', at, ...layer }
  ]);

const makeSpriteFx =
  <TArgs extends unknown[]>({
    cast = [],
    castAt,
    applied = [],
    applyTo,
    impactAt = DEFAULT_IMPACT
  }: SpriteFxOptions<TArgs> &
    Required<Pick<SpriteFxOptions<TArgs>, 'castAt' | 'applyTo'>>) =>
  (...args: TArgs): VFXSequence => {
    const origin = cast.length ? castAt(...args) : null;
    const targets = applied.length ? applyTo(...args).filter(isDefined) : [];
    return [
      ...playAt(origin ? toAnchor(origin) : 'center', cast),
      ...targets.flatMap(target => playAt(toAnchor(target), applied)),
      [{ type: 'wait', duration: impactAt }, { type: 'impact' }]
    ];
  };

const getChosen = (targets: Targets): FxTarget[] => [...targets.cards, ...targets.spaces];

/** The `play` of a spell made of sprites. They are played on what the player chose, unless told otherwise. */
export const spriteFx = (options: SpriteFxOptions<SpellArgs>) =>
  makeSpriteFx<SpellArgs>({
    castAt: (_game, _card, targets) => getChosen(targets)[0],
    applyTo: (_game, _card, targets) => getChosen(targets),
    ...options
  });

/**
 * For the spells that target a battlefield: its Location, at its center,
 * instead of the space that was picked to choose it.
 */
export const chosenBattlefield = (...[, card, { spaces }]: SpellArgs) => {
  const [space] = spaces;
  const { leftBattlefield, rightBattlefield } = card.player.boardSide;
  const battlefield = [leftBattlefield, rightBattlefield].find(
    ({ zone }) => zone === space?.position.zone
  );
  return battlefield?.sharedLocationCard ?? space;
};

/** The `trigger` of a secret made of sprites. They are played on the secret, unless told otherwise. */
export const secretSpriteFx = <TEvent>(options: SpriteFxOptions<SecretArgs<TEvent>>) =>
  makeSpriteFx<SecretArgs<TEvent>>({
    castAt: (_game, card) => card,
    applyTo: (_game, card) => [card],
    ...options
  });

/** A puff of smoke, for the spells and secrets without effects of their own. */
const PUFF: FxLayer[] = [
  { sprite: 'fx_smoke2', animation: 'smokeground', offset: { x: 0, y: -22 } }
];
export const DEFAULT_SPELL_FX = { play: spriteFx({ cast: PUFF }) };
export const DEFAULT_SECRET_FX = { trigger: secretSpriteFx({ cast: PUFF }) };
