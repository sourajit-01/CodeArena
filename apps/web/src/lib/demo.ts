export function countPairs(input: string) {
  const data = input.trim().split(/\s+/).map(Number);
  const [length, target, ...values] = data;
  if (
    length !== values.length ||
    length < 2 ||
    length > 200 ||
    !data.every((n) => Number.isSafeInteger(n) && Math.abs(n) <= 1_000_000_000)
  ) {
    throw new Error(
      "Enter N, the target, and exactly N integer readings (2–200).",
    );
  }
  const seen = new Map<number, number>();
  let matches = 0;
  for (const value of values) {
    matches += seen.get(target - value) ?? 0;
    seen.set(value, (seen.get(value) ?? 0) + 1);
  }
  return matches;
}
