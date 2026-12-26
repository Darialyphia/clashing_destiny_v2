import type { ArtifactBlueprint } from '../../../card-blueprint';
import { boostAbility } from '../../../artifact-boost-utils';
import { defaultCardArt, formatStatsBuff, isMinion, isSpell } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { boostArtifactPersona, type MinionBoost } from '../../../../ai/artifact-personas';
import { isDefined } from '@game/shared';

const CONFIG = {
  BUFF: { cmd: 0, atk: 2, hp: 0 },
  DAMAGE: 1
};

// the damage when a spell is played is not evaluated
const boost: MinionBoost = {
  getStats: () => CONFIG.BUFF
};

export const bloodrageMask: ArtifactBlueprint = {
  id: 'bloodrageMask',
  name: 'Bloodrage Mask',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/bloodrage-mask'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  durability: 3,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    boostAbility({
      id: 'bloodrage-mask-ability',
      label: 'Empower',
      manaCost: 1,
      description: `This turn, give an ally minion ${formatStatsBuff(CONFIG.BUFF)} and "<rt-location locations="battlefield"></rt-location> When you play a Spell, deal ${CONFIG.DAMAGE} damage to all minions here."`,
      boost,
      getModifiers: (game, card, target) => [
        new SimpleAttackBuffModifier('bloodrage-mask-atk-buff', game, card, {
          amount: CONFIG.BUFF.atk
        }),
        new Modifier<MinionCard>('bloodrage-mask-spellwatch', game, card, {
          mixins: [
            new GameEventModifierMixin(game, {
              eventName: GAME_EVENTS.CARD_AFTER_PLAY,
              filter: event =>
                isSpell(event.data.card) && event.data.card.player.equals(target.player),
              async handler() {
                const minionsHere = (target.battlefield?.allSpaces ?? [])
                  .map(space => space.card)
                  .filter(isDefined)
                  .filter(isMinion);
                for (const minion of minionsHere) {
                  await minion.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
                }
              }
            })
          ]
        })
      ]
    })
  ],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: boostArtifactPersona(boost)
};
