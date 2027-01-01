const make = (step, playing) => Object.freeze({ step, playing });

export const Playback = Object.freeze({
  overview: () => make(null, false),
  next: (playback, total) => make(playback.step === null ? 0 : Math.min(playback.step + 1, total - 1), false),
  previous: (playback) => (playback.step === null ? playback : make(Math.max(playback.step - 1, 0), false)),
  jump: (step) => make(step, false),
  play: (playback, total) => make(playback.step === null || playback.step === total - 1 ? 0 : playback.step, true),
  pause: (playback) => make(playback.step, false),
  advance: (playback, total) => (playback.step >= total - 1 ? make(playback.step, false) : make(playback.step + 1, true)),
});
