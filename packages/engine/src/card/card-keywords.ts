import { type Values } from '@game/shared';

export type Keyword = {
  id: string;
  name: string;
  description: string;
  aliases: (string | RegExp)[];
};

export const KEYWORDS = {
  AIRDROP: {
    id: 'airdrop',
    name: 'Airdrop',
    description: 'This minion can be played at a battlefield.',
    aliases: []
  },
  ATTACKER: {
    id: 'attacker',
    name: 'Attacker X',
    description: 'This minion has +X Attack while you have the initiative.',
    aliases: [/attacker [0-9]+/]
  },
  BACKSTAB: {
    id: 'backstab',
    name: 'Backstab X',
    description: 'This minion deals X extra damage when attacking an exhausted minion.',
    aliases: [/backstab [0-9]+/]
  },
  BLAST: {
    id: 'blast',
    name: 'Blast X',
    description:
      'When this dies in a battlefield, deal X damage to a minion in the same battlefield.',
    aliases: [/blast [0-9]+/]
  },
  BURN: {
    id: 'burn',
    name: 'Burn X',
    description: 'This minion must pay X mana to score.',
    aliases: [/burn [0-9]+/, /burn/]
  },
  CLEAVE: {
    id: 'cleave',
    name: 'Cleave X',
    description:
      'When this attacks, it also deals X damage to all other enemies on the same battlefield.',
    aliases: [/cleave [0-9]+/]
  },
  CHANNEL: {
    id: 'channel',
    name: 'Channel',
    description:
      'At the end of the turn, if this card is not exhausted, this card does something.',
    aliases: [/channel/]
  },
  DEFENDER: {
    id: 'defender',
    name: 'Defender X',
    description: 'This minion has +X attack while your opponent has the initiative.',
    aliases: [/defender [0-9]+/]
  },
  DISCOVER: {
    id: 'discover',
    name: 'Discover',
    description: 'pick one card among three choices to add to your hand.',
    aliases: []
  },
  DOUBLE_ATTACK: {
    id: 'double-attack',
    name: 'Double Attack',
    description:
      'The first time this minion attacks each turn, ready it. It cannot score or use abilities for the rest of that turn.',
    aliases: []
  },
  ECHO: {
    id: 'echo',
    name: 'Echo',
    description:
      'When you play this card, add a Fleeting copy of it to your hand without Echo.',
    aliases: []
  },
  EMPOWERED: {
    id: 'empowered',
    name: 'Empowered',
    description: 'This minion has an additional effect.',
    aliases: [/empower/, /disempower/, /disempowered/]
  },
  ENHANCE: {
    id: 'enhance',
    name: 'Enhance X',
    description:
      'If you have X mana, spend it to play this card and gain an additional effect.',
    aliases: [/enhance [0-9]+/]
  },
  EPHEMERAL: {
    id: 'ephemeral',
    name: 'Ephemeral',
    description: 'This card is banished at the end of the turn if it is on the board.',
    aliases: []
  },
  EQUIP: {
    id: 'equip',
    name: 'Equip',
    description:
      'Equip this artifact to an ally minion, granting it bonus effects. Can only be equiped to one target at a time. When the equipped minion takes damage, this loses 1 durability.',
    aliases: [/equipped/]
  },
  FLEETING: {
    id: 'fleeting',
    name: 'Fleeting',
    description: 'This card disappears at the end of the turn if it is in your hand.',
    aliases: []
  },
  FLANKING: {
    id: 'flanking',
    name: 'Flanking',
    description: 'This minion can move between battlefields.',
    aliases: []
  },
  INSTANT: {
    id: 'instant',
    name: 'Instant',
    description: 'You do not lose initiative after playing this card.',
    aliases: []
  },
  INSTANT_ATTACK: {
    id: 'instant-attack',
    name: 'Instant Attack',
    description: 'You do not lose initiative after this minion attacks.',
    aliases: []
  },
  INSTANT_MOVE: {
    id: 'instant-move',
    name: 'Instant Move',
    description: 'You do not lose initiative after this minion moves.',
    aliases: []
  },
  INTIMIDATE: {
    id: 'intimidate',
    name: 'Intimidate',
    description: 'This minion cannot be attacked by minions with a lower mana cost.',
    aliases: []
  },
  LOYALTY: {
    id: 'loyalty',
    name: 'Loyalty X',
    description: 'This card costs X more while it is Off-faction.',
    aliases: [/loyalty [0-9]+/]
  },
  MILL: {
    id: 'mill',
    name: 'Mill (X)',
    description: 'Send the top X cards of your deck to the discard pile.',
    aliases: [/mill [0-9]+/]
  },
  ON_ATTACK: {
    id: 'on-attack',
    name: 'On Attack',
    description: 'Does something when this card declares an attack.',
    aliases: ['on minion attack', 'on hero attack']
  },
  ON_DESTROYED: {
    id: 'on-destroyed',
    name: 'On Destroyed',
    description: 'Does something when this card is destroyed.',
    aliases: ['on death']
  },
  ON_ENGAGE: {
    id: 'on-engage',
    name: 'On Engage',
    description:
      'Does something when this moves or is moved from the base to the battlefield.',
    aliases: []
  },
  ON_ENTER: {
    id: 'on-enter',
    name: 'On Enter',
    description: 'Does something when this card enters the board.',
    aliases: []
  },
  ON_KILL: {
    id: 'on-kill',
    name: 'On Kill',
    description:
      'Does something when this card destroys another minion by attacking or by an effect.',
    aliases: []
  },
  ON_MOVE: {
    id: 'on-move',
    name: 'On Move',
    description: 'Does something when this card moves or is moved.',
    aliases: ['on move to base', 'on move to battlefield']
  },
  ON_RETREAT: {
    id: 'on-retreat',
    name: 'On Retreat',
    description:
      'Does something when this moves or is moved from the battlefield to the base.',
    aliases: []
  },
  ON_SCORE: {
    id: 'on-score',
    name: 'On Score',
    description: 'Does something when this minion scores.',
    aliases: []
  },
  OVERWHELM: {
    id: 'overwhelm',
    name: 'Overwhelm',
    description:
      "When this minion's combat damage, attacking or retaliating, or this spell's damage destroys a minion at a battlefield, you gain influence there equal to the excess damage.",
    aliases: []
  },
  PREDICT: {
    id: 'predict',
    name: 'Predict',
    description:
      'Look at 3 cards from your deck at random, choose one and put it on top of your deck.',
    aliases: []
  },
  PROTECTOR: {
    id: 'protector',
    name: 'Protector',
    description:
      'Enemies on the same battlefield as this can only attack this minion if able.',
    aliases: []
  },
  RECALL: {
    id: 'recall',
    name: 'Recall',
    description: "Return a minion to its owner's hand.",
    aliases: []
  },
  RESERVE: {
    id: 'reserve',
    name: 'Reserve',
    description:
      'Put a card face down in your Reserve. At the start of next turn, after drawing, it is added to your hand (banished if your hand is full).',
    aliases: []
  },
  REGENERATION: {
    id: 'regeneration',
    name: 'Regeneration X',
    description: 'At the start of the turn, heal this minion for X.',
    aliases: [/regeneration [0-9]+/]
  },
  ROOTED: {
    id: 'rooted',
    name: 'Rooted',
    description: 'This minion cannot move or be moved by any effect.',
    aliases: []
  },
  RUSH: {
    id: 'rush',
    name: 'Rush X',
    description: 'You may pay X to wake up this minion when it is summoned.',
    aliases: [/rush [0-9]+/]
  },
  SCRY: {
    id: 'scry',
    name: 'Scry X',
    description:
      'Look at the top X cards of your deck, then put any number of them at the bottom of your deck.',
    aliases: [/scry [0-9]+/]
  },
  SEAL: {
    id: 'seal',
    name: 'Seal',
    description: 'Once sealed, this ability can no longer be used.',
    aliases: []
  },
  SHIELD: {
    id: 'shield',
    name: 'Shield',
    description: 'Prevents the next time this would be damaged.',
    aliases: []
  },
  SPAWN: {
    id: 'spawn',
    name: 'Spawn',
    description: 'Summon a minion in your base at the start of the main phase.',
    aliases: []
  },
  SILENCED: {
    id: 'silenced',
    name: 'Silenced',
    description: 'This cards loses all abilities.',
    aliases: ['silence']
  },
  SPELL_GUARD: {
    id: 'spell_guard',
    name: 'Spell Guard x',
    description: 'Adjacent allies take X less damage from enemy spells.',
    aliases: [/spell guard [0-9]+/]
  },
  SPELLBOOST: {
    id: 'spellboost',
    name: 'Spellboost',
    description:
      'When you play a spell, the Spellboost effects of cards in your hand activate. Effects vary by card',
    aliases: []
  },
  SPELLPOWER: {
    id: 'spellpower',
    name: 'Spellpower X',
    description: 'Increase the damage of your spells by X.',
    aliases: [/spellpower [0-9]+/, 'spellpower']
  },
  STEALTH: {
    id: 'stealth',
    name: 'Stealth',
    description: 'This minion cannot be attacked or targeted  as long as it is awake.',
    aliases: []
  },
  STRUCTURE: {
    id: 'structure',
    name: 'Structure',
    description: 'This minion cannot move, attack, or retaliate.',
    aliases: []
  },
  STUNNED: {
    id: 'stunned',
    name: 'Stun X',
    description:
      'This minion cannot move, attack, score or use abilities this turn. Its controller can pay X mana to remove this effect.',
    aliases: [/stun [0-9]+/, 'stunned']
  },
  TOUGH: {
    id: 'tough',
    name: 'Tough X',
    description: 'This minion takes X less damage from all sources.',
    aliases: [/tough [0-9]+/]
  },
  TRUE_DAMAGE: {
    id: 'true-damage',
    name: 'True Damage',
    description: 'This damage cannot be prevented or reduced.',
    aliases: []
  },
  UNIQUE: {
    id: 'unique',
    name: 'Unique',
    description: 'You can only have one copy of this card on the board at the same time.',
    aliases: []
  },
  VIGILANT: {
    id: 'vigilant',
    name: 'Vigilant',
    description: 'This minion can retaliate while exhausted.',
    aliases: []
  },
  VULNERABLE: {
    id: 'vulnerable',
    name: 'Vulnerable X',
    description: 'This minion takes X more damage from all sources.',
    aliases: [/vulnerable [0-9]+/]
  },
  WALL: {
    id: 'wall',
    name: 'Wall',
    description:
      'This minion cannot move or score. Destroy this at the start of the turn.',
    aliases: []
  },
  WITHER: {
    id: 'wither',
    name: 'Wither X',
    description: 'At the start of the turn, this minion loses X Attack and X Health.',
    aliases: [/wither [0-9]+/]
  },
  ZEAL: {
    id: 'zeal',
    name: 'Zeal X',
    description:
      'This minion gains an effect while on a battlefield that has at least X influence.',
    aliases: [/zeal [0-9]+/]
  }
};

export type KeywordName = Values<typeof KEYWORDS>['name'];
export type KeywordId = Values<typeof KEYWORDS>['id'];

export const getKeywordById = (id: KeywordId): Keyword | undefined =>
  Object.values(KEYWORDS).find(k => k.id === id);

export const getKeywordByIdOrAlias = (idOrAlias: string): Keyword | undefined =>
  Object.values(KEYWORDS).find(
    k =>
      k.id === idOrAlias ||
      k.aliases.some(alias =>
        alias instanceof RegExp
          ? alias.test(idOrAlias.toLocaleLowerCase())
          : alias === idOrAlias
      )
  );
