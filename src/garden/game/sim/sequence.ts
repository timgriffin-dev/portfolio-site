// The cutscene player. A Sequence is data (cutscenes/*.ts): timed tracks of keyed values with an
// ease, events at fixed times, and trick windows. The sim keeps only a sequence's step count in
// its state, so sampling is a pure function of (sequence, step).
export type Track = { key: string; keys: [number, number][]; ease?: string };
export type Sequence = {
  name: string; duration: number; tracks: Track[]; events: { at: number; name: string }[];
  tricks?: { kind: string; from: number; to: number }[];
  [extra: string]: unknown;
};

const STEP = 1 / 60;
// The eases a track can name: how it moves between two keys.
const EASES: Record<string, (k: number) => number> = {
  linear: (k) => k,
  smooth: (k) => k * k * (3 - 2 * k),
  inOut: (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2),
  // Brisk off the mark, easing out: picks up from the speed it already had (the joyride's path).
  glide: (k) => 0.45 * k + 0.55 * k * k * (3 - 2 * k),
  // Up and back down again over the span (the camera's swing in during the ride).
  arch: (k) => Math.sin(Math.PI * k) ** 2, // (from rest and back to rest: no jolt as it starts)
};

export function sample(track: Track, t: number) {
  const K = track.keys, ease = EASES[track.ease ?? "linear"] ?? EASES.linear;
  if (t <= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++) {
    if (t <= K[i][0]) {
      const [t0, a] = K[i - 1], [t1, b] = K[i];
      return a + (b - a) * ease((t - t0) / (t1 - t0));
    }
  }
  return K[K.length - 1][1];
}
// Every track's value at time t.
export function values(seq: Sequence, t: number) {
  const out: Record<string, number> = {};
  for (const tr of seq.tracks) out[tr.key] = sample(tr, t);
  return out;
}
// The events whose time falls in step n (after step n-1, up to and including step n).
export const eventsAt = (seq: Sequence, n: number) =>
  seq.events.filter((e) => e.at > (n - 1) * STEP + 1e-9 && e.at <= n * STEP + 1e-9).map((e) => e.name);
// How far (0..1) into a named trick's window the sequence is at time t.
export function trick(seq: Sequence, kind: string, t: number) {
  const w = seq.tricks?.find((x) => x.kind === kind);
  return w ? Math.max(0, Math.min(1, (t - w.from) / (w.to - w.from))) : 0;
}

// A player for one run of a sequence: step() advances it one fixed step.
export function startSequence(seq: Sequence) {
  let n = 0;
  return {
    step() {
      n++;
      const t = n * STEP;
      return { t, values: values(seq, t), events: eventsAt(seq, n), done: t >= seq.duration - 1e-9 };
    },
  };
}
