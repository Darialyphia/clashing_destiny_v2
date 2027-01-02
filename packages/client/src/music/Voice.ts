/** An equal-power curve drawn with straight lines: two tracks that cross stay as loud as one. */
const FADE_STEPS = 8;
const toGain = (level: number) => Math.sin((level * Math.PI) / 2);

/** One playback of a track, with its own volume. */
export class Voice {
  /** it plays, or will as soon as the browser allows it */
  isOn = false;

  private readonly element = new Audio();
  private readonly gain: GainNode;
  private fade = { from: 0, to: 0, startsAt: 0, duration: 0 };
  private pauseTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly ctx: AudioContext,
    output: AudioNode,
    src: string,
    onProgress: (voice: Voice) => void
  ) {
    this.element.preload = 'none';
    this.element.src = src;
    this.element.addEventListener('timeupdate', () => onProgress(this));
    this.element.addEventListener('ended', () => onProgress(this));

    // iPhones ignore the volume of the element itself
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    ctx.createMediaElementSource(this.element).connect(this.gain);
    this.gain.connect(output);
  }

  /** in seconds, Infinity while it isn't known */
  get remaining() {
    const { duration, currentTime } = this.element;
    return Number.isFinite(duration) ? duration - currentTime : Infinity;
  }

  rewind() {
    this.element.currentTime = 0;
  }

  /** Resolves once it can be heard, without changing its volume. Rejects when the browser doesn't allow it yet. */
  play() {
    this.isOn = true;
    clearTimeout(this.pauseTimer);
    return this.element.play();
  }

  /** @param duration in seconds */
  fadeIn(duration: number) {
    this.fadeTo(1, duration);
  }

  /** @param duration in seconds */
  fadeOut(duration: number) {
    if (!this.isOn) return;
    this.isOn = false;
    this.fadeTo(0, duration);
    clearTimeout(this.pauseTimer);
    if (!duration) return this.element.pause();
    this.pauseTimer = setTimeout(() => this.element.pause(), duration * 1000);
  }

  /** From a click of the player: Safari only lets an element play on its own after that. */
  async unlock() {
    try {
      await this.element.play();
    } catch {
      return;
    }
    if (!this.isOn) this.element.pause();
  }

  private get level() {
    const { from, to, startsAt, duration } = this.fade;
    if (!duration) return to;
    const progress = (this.ctx.currentTime - startsAt) / duration;
    return from + (to - from) * Math.min(1, progress);
  }

  private fadeTo(to: number, duration: number) {
    const from = this.level;
    const startsAt = this.ctx.currentTime;
    this.fade = { from, to, startsAt, duration };

    // on the audio's own clock: the page is often busy loading the next screen meanwhile
    const { gain } = this.gain;
    gain.cancelScheduledValues(startsAt);
    gain.setValueAtTime(toGain(duration ? from : to), startsAt);
    if (!duration) return;
    for (let step = 1; step <= FADE_STEPS; step++) {
      const progress = step / FADE_STEPS;
      gain.linearRampToValueAtTime(
        toGain(from + (to - from) * progress),
        startsAt + duration * progress
      );
    }
  }
}
