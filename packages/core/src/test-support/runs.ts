/**
 * Property-test run counts. Each test keeps its everyday count; a guard run
 * (the property-guard hook, or FC_NUM_RUNS=1000 pnpm test) raises every count
 * to at least FC_NUM_RUNS.
 */
export function runs(base: number): number {
  const floor = Number(process.env['FC_NUM_RUNS'] ?? 0);
  return Number.isFinite(floor) && floor > base ? Math.floor(floor) : base;
}
