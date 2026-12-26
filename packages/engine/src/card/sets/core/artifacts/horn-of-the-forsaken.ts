import type { ArtifactBlueprint } from '../../../card-blueprint';
import { boostAbility } from '../../../artifact-boost-utils';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { OnAttackModifier } from '../../../../modifier/modifiers/on-attack.modifier';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { wraithling } from '../minions/wraithling';
import { FACTION_IDS } from '../../../factions/factions';
import { boostArtifactPersona, type MinionBoost } from '../../../../ai/artifact-personas';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';

const CONFIG = {
  BUFF: { cmd: 0, atk: 1, hp: 0 }
};

const boost: MinionBoost = {
  getStats: () => CONFIG.BUFF,
  evaluateAttackEffect: (_game, card, attacker) =>
    attacker.battlefield?.spaces.some(space => space.isEmpty)
      ? evaluateMinionSummoned(card.player, card.player, wraithling)
      : 0
};

export const hornOfTheForsaken: ArtifactBlueprint = {
  id: 'horn-of-the-forsaken',
  name: 'Horn of the Forsaken',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/horn-of-the-forsaken'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  durability: 3,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    boostAbility({
      id: 'horn-of-the-forsaken-ability',
      label: 'Empower',
      manaCost: 1,
      description: `This turn, give an ally minion ${formatStatsBuff(CONFIG.BUFF)} and \n"<rt-trigger>On Attack</rt-trigger> Summon a <rt-card>Wraithling</rt-card> in an empty space here."`,
      boost,
      getModifiers: (game, card) => [
        new SimpleAttackBuffModifier('horn-of-the-forsaken-atk-buff', game, card, {
          amount: CONFIG.BUFF.atk
        }),
        new OnAttackModifier(game, card, {
          async handler(event) {
            const space = event.data.attacker.battlefield?.spaces.find(
              space => space.isEmpty
            );
            if (!space) return;

            const token = await card.player.generateCard<MinionCard>(
              wraithling.id,
              card.isFoil,
              card.foilEffectId
            );
            await token.playImmediatelyAt(space, { shouldExhaust: false });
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
