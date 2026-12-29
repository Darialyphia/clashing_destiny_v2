import type { ArtifactBlueprint } from '../../../card-blueprint';
import { boostAbility } from '../../../artifact-boost-utils';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { OnKillModifier } from '../../../../modifier/modifiers/on-kill.modifier';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { boostArtifactPersona, type MinionBoost } from '../../../../ai/artifact-personas';
import { evaluateCommandmentGain, predictCombat } from '../../../../ai/evaluation';

const CONFIG = {
  BUFF: { cmd: 0, atk: 1, hp: 0 },
  INFLUENCE_GAINED: 1,
  DURABILITY_RESTORED: 1
};

const boost: MinionBoost = {
  getStats: () => CONFIG.BUFF,
  // the durability restored is not evaluated
  evaluateAttackEffect(game, card, attacker, target, options) {
    const { targetDies, attackerDies } = predictCombat(attacker, target, options);
    if (!targetDies || attackerDies || !attacker.battlefield) return 0;
    return evaluateCommandmentGain(
      game,
      card.player,
      attacker.battlefield.zone,
      CONFIG.INFLUENCE_GAINED
    );
  }
};

export const adamantineClaws: ArtifactBlueprint = {
  id: 'adamantine-claws',
  name: 'Adamantine Claws',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/adamantine-claws'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  durability: 2,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    boostAbility({
      id: 'adamantine-claws-ability',
      label: 'Empower',
      manaCost: 2,
      description: `This turn, give an ally minion ${formatStatsBuff(CONFIG.BUFF)} and "<rt-trigger>On Kill</rt-trigger> Gain ${CONFIG.INFLUENCE_GAINED} influence here and restore ${CONFIG.DURABILITY_RESTORED} durability to this."`,
      boost,
      getModifiers: (game, card, target) => [
        new SimpleAttackBuffModifier('adamantine-claws-atk-buff', game, card, {
          amount: CONFIG.BUFF.atk,
          isUnique: false
        }),
        new OnKillModifier<MinionCard>(game, card, {
          async handler() {
            await target.battlefield?.gainScore(CONFIG.INFLUENCE_GAINED);
            // using the ability may have broken it: it does not come back
            if (card.isOnBoard) await card.gainDurability(CONFIG.DURABILITY_RESTORED);
          }
        })
      ]
    })
  ],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: boostArtifactPersona(boost)
};
