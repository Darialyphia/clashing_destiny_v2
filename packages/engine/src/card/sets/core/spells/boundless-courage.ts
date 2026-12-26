import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { isAloneAt } from '../../../alone-utils';
import {
  defaultCardArt,
  formatStatsBuff,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { evaluateStatBuff, isEphemeral } from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';

const CONFIG = {
  BUFF_PER_ENEMY: { cmd: 1, atk: 3, hp: 3 }
};

const countEnemiesHere = (minion: MinionCard) => {
  const zone = minion.battlefield?.zone;
  return zone ? getMinionsAt(minion.player.opponent, zone).length : 0;
};

const isTarget = (minion: MinionCard) =>
  isAloneAt(minion, minion.location) && countEnemiesHere(minion) > 0;

const getBuff = (minion: MinionCard) => {
  const enemies = countEnemiesHere(minion);
  return {
    cmd: CONFIG.BUFF_PER_ENEMY.cmd * enemies,
    atk: CONFIG.BUFF_PER_ENEMY.atk * enemies,
    hp: CONFIG.BUFF_PER_ENEMY.hp * enemies
  };
};

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) =>
    evaluateStatBuff(game, card.player, target, getBuff(target), {
      thisTurnOnly: isEphemeral(target)
    })
};

export const boundlessCourage: SpellBlueprint<MinionCard> = {
  id: 'boundless-courage',
  name: 'Boundless Courage',
  description: dedent /*html*/ `
  Choose an ally minion with no other allies at its battlefield. Give it ${formatStatsBuff(CONFIG.BUFF_PER_ENEMY)} for each enemy there.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/boundless-courage'),
  sounds: {
    play: 'sfx_neutral_dancingblades_death'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleAllyMinionTargetRules.canPlay(game, card, isTarget),
  getTargets: (game, card) =>
    singleAllyMinionTargetRules.getTargets({
      game,
      card,
      label: 'Select an ally minion alone against enemies',
      predicate: isTarget,
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isTarget
      ),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    // things can change in response to the spell
    if (!target || !isTarget(target)) return;

    await target.modifiers.add(
      new SimpleStatsBuffModifier<MinionCard>('boundless-courage', game, card, {
        ...getBuff(target),
        name: 'Boundless Courage',
        // each one keeps the bonus it was played with
        isUnique: false
      })
    );
  },
  aiHints: targetedSpellPersona(targeting)
};
