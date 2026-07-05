// Fixed-timestep logic loop decoupled from rendering. Logic runs at 10 Hz;
// rendering runs at display refresh via requestAnimationFrame in main.js.

const LOGIC_STEP = 0.1; // seconds
const MAX_CATCHUP = 2; // seconds of catch-up per frame; beyond this, offline handles it

export function createGameLoop(update) {
  let accumulator = 0;
  let last = null;

  return {
    /** Advance logic based on real elapsed time. Call once per animation frame. */
    frame(nowMs) {
      if (last === null) last = nowMs;
      let elapsed = (nowMs - last) / 1000;
      last = nowMs;
      if (elapsed > MAX_CATCHUP) elapsed = MAX_CATCHUP;
      accumulator += elapsed;
      while (accumulator >= LOGIC_STEP) {
        accumulator -= LOGIC_STEP;
        update(LOGIC_STEP, nowMs);
      }
    },
    reset() {
      last = null;
      accumulator = 0;
    },
  };
}
