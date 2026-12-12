import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';

export const drainingWave: SpellBlueprint<MinionCard> = {
  id: 'drainingWave',
  name: 'Draining Wave',
  description: dedent /*html*/ `
  Deal 2 damage to an enemy minion at a battlefield, then heal all ally minions at that battlefield for 2.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/draining-wave'),
  sounds: {
    play: 'sfx_neutral_alcuinloremaster_attack_impact'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) =>
    singleEnemyMinionTargetRules.canPlay(game, card, minion => minion.isOnBattlefield),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        minion => minion.isOnBattlefield
      ),
      canCancel: true,
      predicate: minion => minion.isOnBattlefield,
      aiHints: {
        shouldPick: () => 1
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    // capture before dealing damage, the target might die
    const allyBattlefield = target.battlefield?.opponentBattlefield;

    await target.takeDamage(card, new SpellDamage(2, card));

    if (!allyBattlefield) return;
    const allies = allyBattlefield.spaces
      .map(space => space.card)
      .filter((minion): minion is MinionCard => !!minion);

    for (const ally of allies) {
      await ally.heal(2);
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
