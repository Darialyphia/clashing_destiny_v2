import dedent from 'dedent';
import type { ArtifactBlueprint } from '../../../card-blueprint';
import { battlefieldTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { ArtifactCard } from '../../../entities/artifact.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { AbilityDamage } from '../../../../utils/damage';
import { artifactPersona } from '../../../../ai/artifact-personas';
import {
  BATTLEFIELD_ZONES,
  evaluateAoeDamage,
  evaluateManaGained,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';

const CONFIG = {
  DAMAGE: 1,
  MANA_PER_SURVIVOR: 1,
  DURABILITY_LOSS: 1
};

const getMinionsHere = (card: ArtifactCard, zone: BattlefieldZone) => [
  ...getMinionsAt(card.player, zone),
  ...getMinionsAt(card.player.opponent, zone)
];

const isAnyMinionAt = (card: ArtifactCard, zone: BattlefieldZone) =>
  getMinionsHere(card, zone).length > 0;

const evaluateReaction = (game: Game, card: ArtifactCard, zone: BattlefieldZone) => {
  const { player } = card;
  const survivors = getMinionsAt(player, zone).filter(ally => {
    const damage = new AbilityDamage(CONFIG.DAMAGE).getFinalAmount(ally);
    return damage > 0 && damage < ally.remainingHp;
  });
  // mana is lost at the end of the turn: only what the hand can use counts
  const missingMana =
    player.cardManager.hand
      .filter(handCard => !handCard.equals(card))
      .reduce((total, handCard) => total + handCard.manaCost, 0) - player.mana;
  const manaGained = Math.min(
    survivors.length * CONFIG.MANA_PER_SURVIVOR,
    Math.max(0, missingMana)
  );

  return (
    evaluateAoeDamage(
      game,
      player,
      () => new AbilityDamage(CONFIG.DAMAGE),
      getMinionsHere(card, zone)
    ) + evaluateManaGained(player, player, manaGained)
  );
};

const evaluateBestReaction = (game: Game, card: ArtifactCard) =>
  Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateReaction(game, card, zone)));

export const rageReactor: ArtifactBlueprint = {
  id: 'rage-reactor',
  name: 'Rage Reactor',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/rage-reactor'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  durability: 3,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    {
      id: 'rage-reactor-ability',
      label: 'Overheat',
      description: dedent /*html*/ `
      Deal ${CONFIG.DAMAGE} damage to all minions at target battlefield. Gain ${CONFIG.MANA_PER_SURVIVOR} mana for each of your minions damaged this way that survives. This loses ${CONFIG.DURABILITY_LOSS} durability.
      `,
      manaCost: 1,
      shouldExhaust: true,
      shouldHideTargetArrows: true,
      canUse: (_game, card) => BATTLEFIELD_ZONES.some(zone => isAnyMinionAt(card, zone)),
      getTargets: (game, card) =>
        battlefieldTargetRules.getTargets({
          game,
          card,
          label: 'Select a battlefield',
          canCancel: true,
          predicate: ({ space }) =>
            isAnyMinionAt(card, space.position.zone as BattlefieldZone),
          aiHints: {
            shouldPick: space =>
              evaluateReaction(game, card, space.position.zone as BattlefieldZone)
          }
        }),
      async onResolve(_game, card, targets) {
        const [space] = targets.spaces;
        if (!space) return;

        const damagedAllies: MinionCard[] = [];
        for (const minion of getMinionsHere(
          card,
          space.position.zone as BattlefieldZone
        )) {
          const { damageTaken } = minion.damageTracker;
          await minion.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
          // damage that was entirely prevented (Shield, Tough...) is not damage taken
          const isDamaged = minion.damageTracker.damageTaken > damageTaken;
          if (isDamaged && minion.isAlly(card)) damagedAllies.push(minion);
        }

        const survivors = damagedAllies.filter(ally => ally.isAlive);
        if (survivors.length > 0) {
          await card.player.gainMana(survivors.length * CONFIG.MANA_PER_SURVIVOR);
        }

        await card.loseDurability(CONFIG.DURABILITY_LOSS);
      },
      aiHints: {
        shouldUse: evaluateBestReaction
      }
    }
  ],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: artifactPersona(evaluateBestReaction)
};
