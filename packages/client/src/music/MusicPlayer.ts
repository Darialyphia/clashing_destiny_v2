import { TRACKS, type TrackId } from './tracks';
import { Voice } from './Voice';

// --- in seconds
const CROSSFADE = 1.5;
/** what a sudden track leaves to the previous one: without it, the cut clicks */
const CUT = 0.1;
/** a track never stops at once, but it leaves room for what comes next */
const FADE_OUT = 0.8;
const VOLUME_SMOOTHING = 0.15;

/** two voices, so that the end of a track can cross with its start */
type Deck = { voices: [Voice, Voice]; active: 0 | 1 };

/** Plays one track at a time, in a loop. Tracks cross with each other when it changes, except the sudden ones, and with themselves when they loop. */
export class MusicPlayer {
  private readonly ctx = new AudioContext();
  private readonly master = this.ctx.createGain();
  private readonly decks: Record<TrackId, Deck>;
  private track: TrackId | null = null;
  private isPaused = false;
  private isRestarting = false;
  private current: Voice | null = null;

  constructor() {
    this.master.gain.value = 0;
    this.master.connect(this.ctx.destination);

    const createVoice = (id: TrackId) =>
      new Voice(this.ctx, this.master, TRACKS[id].src, voice => {
        if (voice !== this.current || voice.remaining > CROSSFADE) return;
        this.isRestarting = true;
        this.update();
      });
    const createDeck = (id: TrackId): Deck => ({
      voices: [createVoice(id), createVoice(id)],
      active: 0
    });
    this.decks = { menu: createDeck('menu'), battle: createDeck('battle') };
  }

  setTrack(track: TrackId | null) {
    if (track === this.track) return;
    this.track = track;
    this.isRestarting = !!track && !TRACKS[track].isResumed;
    this.update({ isSudden: !!track && TRACKS[track].isSudden });
  }

  /** Right away, and it goes on from there after. */
  setPaused(isPaused: boolean) {
    if (isPaused === this.isPaused) return;
    this.isPaused = isPaused;
    this.update();
  }

  /** @param gain from 0 to 1 */
  setVolume(gain: number) {
    this.master.gain.setTargetAtTime(
      gain,
      this.ctx.currentTime,
      VOLUME_SMOOTHING
    );
  }

  /** Browsers keep the sound off until the player does something: call it then. Resolves once the sound is on. */
  async unlock() {
    for (const voice of this.voices) void voice.unlock();
    await this.ctx.resume();
  }

  private get voices() {
    return Object.values(this.decks).flatMap(deck => deck.voices);
  }

  private update({ isSudden } = { isSudden: false }) {
    if (!this.track || this.isPaused) {
      this.current = null;
      this.fadeOutOthers(this.isPaused ? 0 : FADE_OUT);
      return;
    }

    const deck = this.decks[this.track];
    if (this.isRestarting) {
      // the other voice may still be heard
      deck.active = deck.active ? 0 : 1;
      deck.voices[deck.active].rewind();
      this.isRestarting = false;
    }
    void this.changeTo(deck.voices[deck.active], isSudden);
  }

  private async changeTo(voice: Voice, isSudden: boolean) {
    this.current = voice;
    // phones can stop it while the game is in the background
    if (this.ctx.state !== 'running') void this.ctx.resume();
    try {
      // the previous track plays on until this one is loaded
      await voice.play();
    } catch {
      // not allowed yet, see unlock
    }
    if (this.current !== voice) return;
    voice.fadeIn(isSudden ? 0 : CROSSFADE);
    this.fadeOutOthers(isSudden ? CUT : CROSSFADE);
  }

  private fadeOutOthers(duration: number) {
    for (const voice of this.voices) {
      if (voice !== this.current) voice.fadeOut(duration);
    }
  }
}
