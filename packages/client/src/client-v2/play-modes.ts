import lobbiesArt from '@/assets/backgrounds/modes/lobbies.webp';
import matchmakingArt from '@/assets/backgrounds/modes/matchmaking.webp';
import sandboxArt from '@/assets/backgrounds/modes/sandbox.webp';
import soloArt from '@/assets/backgrounds/modes/singleplayer.webp';
import watchArt from '@/assets/backgrounds/modes/watch-ai.webp';

export type ModeId = 'matchmaking' | 'solo' | 'lobby' | 'sandbox' | 'watch';

export type Mode = {
  id: ModeId;
  name: string;
  cta: string;
  /** what the big Play button is made of: its lit part, then the one in the shade */
  colors: [string, string];
  description: string;
  /** its panel on the mode selection screen */
  art: string;
  /** behind the deck setup */
  background: string;
  /** the minions facing each other */
  left: string;
  right: string;
  /** who fights, in the modes where the player chooses both decks */
  sides?: [string, string];
};

export const MODES: Mode[] = [
  {
    id: 'matchmaking',
    name: 'Matchmaking',
    cta: 'Play',
    colors: ['#38d3ea', '#1498c4'],
    description: 'Queue up against players of similar skill level.',
    art: matchmakingArt,
    background: 'backgrounds/ranked',
    left: 'argeon-highmane',
    right: 'lilithe-blightchaser'
  },
  {
    id: 'solo',
    name: 'Singleplayer',
    cta: 'Play',
    colors: ['#ffad3b', '#dc6a18'],
    description: 'Face an AI opponent, with the decks of your choice.',
    art: soloArt,
    background: 'backgrounds/home_hero',
    left: 'zirix-starstrider',
    right: 'archon-spellbinder',
    sides: ['You', 'AI']
  },
  {
    id: 'lobby',
    name: 'Lobbies',
    cta: 'Browse',
    colors: ['#5fdb7f', '#1b985a'],
    description: 'Create or join a custom game, or spectate your friends.',
    art: lobbiesArt,
    background: 'backgrounds/lobbies',
    left: 'kaleos-xaan',
    right: 'vaath-the-immortal'
  },
  {
    id: 'sandbox',
    name: 'Sandbox',
    cta: 'Start',
    colors: ['#b78eff', '#7648da'],
    description: 'Control both players to practice your strategies.',
    art: sandboxArt,
    background: 'backgrounds/sandbox',
    left: 'kaleos-xaan',
    right: 'kaleos-xaan',
    sides: ['Player 1', 'Player 2']
  },
  {
    id: 'watch',
    name: 'Watch AI',
    cta: 'Watch',
    colors: ['#ff7f9c', '#d0325f'],
    description: 'Sit back while two AIs fight with the decks you pick.',
    art: watchArt,
    background: 'backgrounds/battle-background-hirez',
    left: 'vaath-the-immortal',
    right: 'zirix-starstrider',
    sides: ['AI 1', 'AI 2']
  }
];
