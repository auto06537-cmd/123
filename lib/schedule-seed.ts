export const MAX_GENERATION_SEED = 2147483647;

export function parseGenerationSeed(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= MAX_GENERATION_SEED
    ? value : undefined;
}

export function newGenerationSeed() {
  return Math.floor(Math.random() * MAX_GENERATION_SEED) + 1;
}

// Reproducible search order. This generator is only for timetable choices.
export function generationRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
