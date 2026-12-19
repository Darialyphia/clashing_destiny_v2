import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { VigilantModifier } from '../../../../modifier/modifiers/vigilant.modifier';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { ProtectorModifier } from '../../../../modifier/modifiers/protector.modifier';
import { ZealModifier } from '../../../../modifier/modifiers/zeal.modifier';
import { DefenderModifier } from '../../../../modifier/modifiers/defender.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { zealTrait } from '../../../../ai/minion-traits';
import { evaluateStatBuff } from '../../../../ai/evaluation';

const CONFIG = {
  ZEAL: 3,
  DEFENDER: 2
};

export const silverGuardKnight: MinionBlueprint = {
  id: 'silverguard-knight',
  name: 'Silverguard Knight',
  description: dedent /*html*/ `
  <rt-keyword>Protector</rt-keyword>, <rt-keyword>Defender ${CONFIG.DEFENDER}</rt-keyword>.
  <rt-keyword>Zeal ${CONFIG.ZEAL}</rt-keyword>: I gain <rt-keyword>Vigilant</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/silverguard-knight'),
  sounds: {
    play: 'sfx_spell_immolation_b',
    attack: 'sfx_f1tank_attack_swing',
    dealDamage: 'sfx_f1tank_attack_impact',
    takeDamage: 'sfx_f1tank_hit',
    death: 'sfx_f1tank_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 0,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new ProtectorModifier(game, card));
    await card.modifiers.add(
      new DefenderModifier(game, card, { amount: CONFIG.DEFENDER })
    );
    await card.modifiers.add(
      new ZealModifier('silverguard-knight-zeal', game, card, {
        amount: CONFIG.ZEAL,
        zealedModifiers: [new VigilantModifier(game, card)]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // Defender only works on the opponent's turn: about half of permanent attack
    zealTrait(CONFIG.ZEAL, (game, card) =>
      evaluateStatBuff(
        game,
        card.player,
        card,
        { atk: CONFIG.DEFENDER },
        { thisTurnOnly: true }
      )
    )
  )
};
