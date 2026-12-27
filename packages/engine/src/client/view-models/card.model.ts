import type { SerializedCard } from '../../card/entities/card.entity';
import type { SerializedMinionCard } from '../../card/entities/minion.entity';
import type { SerializedSpellCard } from '../../card/entities/spell.entity';
import { getFoilEffect } from '../../card/foil-effects';
import { getCardSkin } from '../../card/card-skins';
import type { GameClient, GameStateEntities } from '../client';
import type { MinionSounds, SerializedTargets } from '../../card/card-blueprint';
import type { PlayerViewModel } from './player.model';
import type { ModifierViewModel } from './modifier.model';
import type { GameClientState } from '../controllers/state-controller';
import { CARD_KINDS, type CardKind, type CardSpeed } from '../../card/card.enums';
import { UseAbilityAction } from '../actions/use-ability';
import { INTERACTION_STATES, COMBAT_STEPS } from '../../game/game.enums';
import { AbilityViewModel } from './ability.model';
import { PatchApplier } from '../patch-applier';
import type { PatchOperation } from '../../game/systems/patch-types';
import type { BoardSpaceViewModel } from './board-space.model';
import type { SerializedArtifactCard } from '../../card/entities/artifact.entity';
import { SelectCardOnBoardAction } from '../actions/select-card-on-board';
import { AttackAction } from '../actions/attack';
import { DeclareRetaliationAction } from '../actions/retaliate';
import type { FactionId } from '../../card/factions/factions';

type CardData = SerializedSpellCard | SerializedMinionCard | SerializedArtifactCard;

export type CardActionRule = {
  id: string;
  predicate: (card: CardViewModel, state: GameClientState) => boolean;
  getLabel: (card: CardViewModel) => string;
  handler: (card: CardViewModel) => void;
};

export class CardViewModel {
  private static patchApplier = new PatchApplier();
  private getEntities: () => GameStateEntities;

  private getClient: () => GameClient;

  constructor(
    private data: SerializedCard,
    entityDictionary: GameStateEntities,
    client: GameClient
  ) {
    this.getEntities = () => entityDictionary;
    this.getClient = () => client;
  }

  equals(unit: CardViewModel | SerializedCard) {
    return this.id === unit.id;
  }

  update<T extends CardKind>(data: Partial<CardData & { kind: T }>) {
    this.data = Object.assign({}, this.data, data);
    return this;
  }

  /**
   * Update using patch operations for granular changes
   */
  updateWithPatches(patches: PatchOperation[]) {
    this.data = CardViewModel.patchApplier.applyPatches(this.data, patches);
    return this;
  }

  // the serialized entity this view model wraps, used to check for drift from the server state
  serialize(): SerializedCard {
    return this.data;
  }

  clone() {
    return new CardViewModel(this.data, this.getEntities(), this.getClient());
  }

  get id() {
    return this.data.id;
  }

  get name() {
    return this.data.name;
  }

  get description() {
    return this.data.description;
  }

  get faction() {
    if ('faction' in this.data) {
      return this.data.faction as FactionId | null;
    }
    return null;
  }

  get art() {
    return {
      isFullArt: this.data.art.isFullArt,
      dimensions: 'dimensions' in this.data.art ? this.data.art.dimensions : undefined,
      foil: this.data.foilEffectId
        ? getFoilEffect(this.data.foilEffectId).options
        : this.data.art.foil,
      main: `cards/${this.data.art.main}`,
      bg: `cards/${this.data.art.bg}`,
      foilBg: this.data.art.foilBg ? `cards/${this.data.art.foilBg}` : undefined,
      foilMain: this.data.art.foilMain ? `cards/${this.data.art.foilMain}` : undefined,
      sprite: `cards/${this.data.art.sprite}`
    };
  }

  /** The card's own sounds. Only minions have others than `play`, and a sound the card lacks is undefined. */
  get sounds(): MinionSounds {
    return this.data.sounds ?? {};
  }

  get isSelected() {
    return this.getClient().ui.selectedCard?.equals(this) ?? false;
  }

  get isRevealed() {
    return this.data.isRevealed;
  }

  get isFoil() {
    return this.data.isFoil;
  }

  get cardSkinId() {
    return getCardSkin(this.data.cardSkinId).id;
  }

  get kind() {
    return this.data.kind;
  }

  get rarity() {
    return this.data.rarity;
  }

  get keywords() {
    return (this.data.keywords ?? []) as string[];
  }

  get countdown() {
    if ('countdown' in this.data) {
      return this.data.countdown as number;
    }

    return null;
  }

  get maxCountdown() {
    if ('maxCountdown' in this.data) {
      return this.data.maxCountdown as number;
    }

    return null;
  }

  get hasSummoningSickness() {
    if ('hasSummoningSickness' in this.data) {
      return this.data.hasSummoningSickness as boolean;
    }

    return false;
  }

  get manaCost() {
    if ('manaCost' in this.data) {
      return this.data.manaCost as number;
    }
    return null;
  }

  // what playing the card spends right away: Secrets only pay part of their cost when set
  get upfrontCost() {
    if ('upfrontCost' in this.data) {
      return this.data.upfrontCost as number;
    }
    return this.manaCost;
  }

  get manaSupply() {
    if ('manaSupply' in this.data) {
      return this.data.manaSupply as number;
    }
    return null;
  }

  get baseManaSupply() {
    return this.data.baseManaSupply;
  }

  get baseManaCost() {
    if ('baseManaCost' in this.data) {
      return this.data.baseManaCost as number;
    }
    return null;
  }

  get stats() {
    if ('stats' in this.data) {
      return this.data.stats as { might: number; focus: number; wisdom: number };
    }
    return null;
  }

  get speed() {
    if ('speed' in this.data) {
      return this.data.speed as CardSpeed;
    }
    return null;
  }

  get subKind() {
    if ('subKind' in this.data) {
      return this.data.subKind as string;
    }
    return null;
  }

  get unplayableReason() {
    return this.data.unplayableReason;
  }

  get location() {
    return this.data.location;
  }

  get atk() {
    if ('atk' in this.data) {
      return this.data.atk as number;
    }

    return null;
  }

  get baseAtk() {
    if ('baseAtk' in this.data) {
      return this.data.baseAtk as number;
    }
    return null;
  }

  get maxHp() {
    if ('maxHp' in this.data) {
      return this.data.maxHp as number;
    }

    return null;
  }

  get baseMaxHp() {
    if ('baseMaxHp' in this.data) {
      return this.data.baseMaxHp as number;
    }

    return null;
  }

  get hp() {
    if ('remainingHp' in this.data) {
      return this.data.remainingHp as number;
    }

    return null;
  }

  // player level required to play the card, null for cards without a level (locations)
  get level() {
    return this.data.level;
  }

  // experience gained when banishing the card from the supply
  get exp() {
    return this.data.exp;
  }

  // null for cards without a faction (Locations)
  get factionId() {
    return this.data.factionId;
  }

  get spellpower() {
    if ('spellPower' in this.data) {
      return this.data.spellPower as number;
    }

    return null;
  }

  get baseSpellpower() {
    if ('baseSpellPower' in this.data) {
      return this.data.baseSpellPower as number;
    }
    return null;
  }

  get commandment() {
    if ('commandment' in this.data) {
      return this.data.commandment as number;
    }

    return null;
  }

  get baseCommandment() {
    if ('baseCommandment' in this.data) {
      return this.data.baseCommandment as number;
    }
    return null;
  }

  get maxDurability() {
    if ('maxDurability' in this.data) {
      return this.data.maxDurability as number;
    }

    return null;
  }

  get durability() {
    if ('remainingDurability' in this.data) {
      return this.data.remainingDurability as number;
    }

    return null;
  }

  get canPlay() {
    return this.data.canPlay;
  }

  // false for a Spell that resolves as soon as it is declared
  get hasTargets() {
    if ('hasTargets' in this.data) {
      return this.data.hasTargets as boolean;
    }
    return true;
  }

  get potentialAttackTargets() {
    if ('potentialAttackTargets' in this.data) {
      return (
        this.data.potentialAttackTargets as SerializedMinionCard['potentialAttackTargets']
      ).map(targetId => {
        return this.getEntities()[targetId] as CardViewModel;
      });
    }

    return [];
  }

  get potentialMoveTargets() {
    if ('potentialMoveTargets' in this.data) {
      return (
        this.data.potentialMoveTargets as SerializedMinionCard['potentialMoveTargets']
      ).map(spaceId => {
        return this.getEntities()[spaceId] as BoardSpaceViewModel;
      });
    }

    return [];
  }

  get canScore() {
    if ('canScore' in this.data) {
      return this.data.canScore as boolean;
    }

    return false;
  }

  get canAttack() {
    return this.potentialAttackTargets.length > 0;
  }

  canAttackAt(card: CardViewModel) {
    if (!this.canAttack) return false;
    return this.potentialAttackTargets.some(target => target.id === card.id);
  }

  canMoveTo(space: BoardSpaceViewModel) {
    if (!this.canMove) return false;

    return this.potentialMoveTargets.some(target => target.id === space.id);
  }

  get canBlock() {
    if ('canBlock' in this.data) {
      return this.data.canBlock as boolean;
    }
    return false;
  }

  get canRetaliate() {
    if ('canRetaliate' in this.data) {
      return this.data.canRetaliate as boolean;
    }
    return false;
  }

  get canBeTargeted() {
    const client = this.getClient();
    const state = client.stateManager.state;
    const canSelect =
      state.interaction.state === INTERACTION_STATES.SELECTING_CARDS_ON_BOARD &&
      state.interaction.ctx.elligibleCards.some(id => id === this.id) &&
      client.getActivePlayerIds().includes(client.playerId);

    const canAttack =
      state.interaction.state === INTERACTION_STATES.IDLE &&
      state.combat.step === COMBAT_STEPS.DECLARE_TARGET &&
      state.combat.potentialTargets.some(id => id === this.id) &&
      client.getActivePlayerIds().includes(client.playerId);

    return canSelect || canAttack;
  }

  get isExhausted() {
    return this.data.isExhausted;
  }

  get indexInHand() {
    if (this.data.location !== 'hand') {
      return null;
    }

    return this.player.handSlots.findIndex(slot => slot.cardId === this.id);
  }

  get preResponseTargets() {
    if ('preResponseTargets' in this.data) {
      return this.data.preResponseTargets as SerializedTargets[];
    }

    return null;
  }

  get isAttacking() {
    const relevantKinds: CardKind[] = [CARD_KINDS.MINION];
    if (!relevantKinds.includes(this.kind)) {
      return false;
    }
    const state = this.getClient().state;

    return state.combat.attacker === this.id;
  }

  get canMove() {
    if ('canMove' in this.data) {
      return this.data.canMove as boolean;
    }

    return false;
  }

  get hasMovedThisTurn() {
    if ('hasMovedThisTurn' in this.data) {
      return this.data.hasMovedThisTurn as boolean;
    }

    return false;
  }

  get player() {
    return this.getEntities()[this.data.player] as PlayerViewModel;
  }

  get modifiers() {
    return this.data.modifiers.map(modifierId => {
      return this.getEntities()[modifierId] as ModifierViewModel;
    });
  }

  play() {
    const hand = this.player.hand;

    const index = hand.findIndex(card => card.id === this.id);
    if (index === -1) return;

    this.getClient().declarePlayCard(this);
  }

  get abilities() {
    if ('abilities' in this.data) {
      return (this.data.abilities as string[]).map(ability => {
        return this.getEntities()[ability] as AbilityViewModel;
      });
    }

    return [];
  }

  get abilityActions() {
    return this.abilities.map(ability => new UseAbilityAction(this.getClient(), ability));
  }

  get hasAction() {
    return this.canMove || this.canAttack || this.abilityActions.length > 0;
  }

  get clickActions() {
    return [
      new AttackAction(this.getClient()),
      new SelectCardOnBoardAction(this.getClient())
    ];
  }

  get retaliateAction() {
    return new DeclareRetaliationAction(this.getClient());
  }

  get currentClickAction() {
    const state = this.getClient().stateManager.state;
    return this.clickActions.find(action => action.predicate(this, state));
  }
}
