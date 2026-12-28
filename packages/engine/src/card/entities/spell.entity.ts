import type { Game } from '../../game/game';
import type { Player } from '../../player/player.entity';
import { Interceptable } from '../../utils/interceptable';
import {
  serializeTargets,
  type Targets,
  type SerializedTargets,
  type SpellBlueprint
} from '../card-blueprint';
import {
  Card,
  makeCardInterceptors,
  type CardInterceptors,
  type CardOptions,
  type SerializedCard
} from './card.entity';
import { CARD_EVENTS, type CardSpeed } from '../card.enums';
import { CardPlayEvent } from '../card.events';
import { GAME_PHASES } from '../../game/game.enums';
import { noTargets } from '../no-targets';
import { DEFAULT_SPELL_FX } from '../sprite-fx';

export type SerializedSpellCard = SerializedCard & {
  manaCost: number;
  baseManaCost: number;
  targets: SerializedTargets | null;
  hasTargets: boolean;
  speed: CardSpeed;
};
export type SpellCardInterceptors = CardInterceptors & {
  canPlay: Interceptable<boolean, SpellCard>;
  canBeTargeted: Interceptable<boolean, SpellCard>;
};

export class SpellCard extends Card<
  SerializedSpellCard,
  SpellCardInterceptors,
  SpellBlueprint
> {
  private targets: Targets | null = null;

  constructor(game: Game, player: Player, options: CardOptions<SpellBlueprint>) {
    super(
      game,
      player,
      {
        ...makeCardInterceptors(),
        canPlay: new Interceptable(),
        canBeTargeted: new Interceptable()
      },
      options
    );
  }

  isValidMovementPosition() {
    return false;
  }

  get canBeTargeted(): boolean {
    return this.interceptors.canBeTargeted.getValue(true, this);
  }

  // whether playing it asks for something: without targets, it resolves as soon as it is declared
  get hasTargets() {
    return this.blueprint.getTargets !== noTargets;
  }

  get isCorrectPhaseToPlay() {
    const currentPhase = this.game.gamePhaseSystem.getContext().state;
    return currentPhase === GAME_PHASES.PLAY_CARD || currentPhase === GAME_PHASES.MAIN;
  }

  canPlay() {
    return this.interceptors.canPlay.getValue(
      this.canPlayBase &&
        this.blueprint.canPlay(this.game, this) &&
        this.isCorrectPhaseToPlay,
      this
    );
  }

  async playWithTargets(targets: Targets) {
    this.targets = targets;

    await this.insertInChainOrExecute(
      async () => {
        await this.reveal();
        await this.game.vfxSystem.playSequence(() =>
          (this.blueprint.fx ?? DEFAULT_SPELL_FX).play(this.game, this, this.targets!)
        );
        await this.blueprint.onPlay(this.game, this, this.targets!);
        await this.dispose();
        this.targets = null;
      },
      { targets: this.targets }
    );
  }

  async play() {
    await this.game.emit(
      CARD_EVENTS.CARD_DECLARE_PLAY,
      new CardPlayEvent({ card: this })
    );
    const targetsResult = await this.blueprint.getTargets(this.game, this);
    if (targetsResult.cancelled) {
      return { cancelled: true };
    }
    // await this.payManaCost();
    await this.playWithTargets(targetsResult.result);
    return { cancelled: false };
  }

  serialize(): SerializedSpellCard {
    return {
      ...this.serializeBase(),
      manaCost: this.manaCost,
      baseManaCost: this.blueprint.manaCost,
      targets: this.targets ? serializeTargets(this.targets) : null,
      hasTargets: this.hasTargets,
      speed: this.speed
    };
  }
}
