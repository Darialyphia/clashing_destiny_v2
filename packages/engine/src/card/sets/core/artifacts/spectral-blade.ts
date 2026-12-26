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
  BUFF: { cmd: 0, atk: 2, hp: 0 },
  INFLUENCE_STOLEN: 1
};

const boost: MinionBoost = {
  getStats: () => CONFIG.BUFF,
  // the influence the opponent loses is not evaluated
  evaluateAttackEffect(game, card, attacker, target, options) {
    const { targetDies, attackerDies } = predictCombat(attacker, target, options);
    if (!targetDies || attackerDies || !attacker.battlefield) return 0;
    return evaluateCommandmentGain(
      game,
      card.player,
      attacker.battlefield.zone,
      CONFIG.INFLUENCE_STOLEN
    );
  }
};

export const spectralBlade: ArtifactBlueprint = {
  id: 'spectral-blade',
  name: 'Spectral Blade',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/spectral-blade'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  durability: 2,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    boostAbility({
      id: 'spectral-blade-ability',
      label: 'Empower',
      manaCost: 2,
      description: `This turn, give an ally minion ${formatStatsBuff(CONFIG.BUFF)} and "<rt-trigger>On Kill</rt-trigger> Steal ${CONFIG.INFLUENCE_STOLEN} influence here."`,
      boost,
      getModifiers: (game, card, target) => [
        new SimpleAttackBuffModifier('spectral-blade-atk-buff', game, card, {
          amount: CONFIG.BUFF.atk
        }),
        new OnKillModifier<MinionCard>(game, card, {
          async handler() {
            if (!target.battlefield) return;

            const { battlefield } = target;
            await battlefield.opponentBattlefield.loseScore(CONFIG.INFLUENCE_STOLEN);
            await battlefield.gainScore(CONFIG.INFLUENCE_STOLEN);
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
