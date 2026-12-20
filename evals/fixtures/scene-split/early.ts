// Control for E241: three reads above their declarations (lines 4, 5 and 13), and reads that are fine.
export function mount(time: number) {
  function life(t: number) {
    flyer.update(t);
    if (tNight > 0) hoisted();
  }
  const flyer = { update(_: number) {} };
  let tNight = 0;
  function hoisted() { return flyer; } // a function declaration may be read early
  life(time);
  const shadow = () => { const flyer = 1; return flyer; }; // its own flyer, declared first
  const obj = { tNight: 1, late: 2 }; // keys, not reads
  const early = () => late;
  const late = obj.late;
  type Stage = "a"; // types aren't values
  const s: Stage = "a";
  return [shadow, early, s, tNight];
}
