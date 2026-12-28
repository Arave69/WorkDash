/** `moved`, `over`, `idlePersonal`, `noLearning` and `unusedResults` hold only what already passed its limit. */
export type AdviceFacts = {
  ratios: number[];
  moved: { title: string; times: number }[];
  over: { title: string; days: number }[];
  idlePersonal: string[];
  noLearning: boolean;
  unusedResults: string[];
};

type Advice = { fact: string; action: string };

function estimates(ratios: number[]): Advice | null {
  if (ratios.length < 5) return null;
  const sorted = [...ratios].sort((a, b) => a - b);
  const middle = (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
  // Rounded down so "at least" stays true. The small step up undoes floating-point noise (1.2999999999999998).
  const tenths = Math.floor(middle * 10 + 1e-9);
  if (tenths < 13) return null;
  return {
    fact: `Half of your last ${ratios.length} estimated tasks took at least ${tenths / 10} times their estimate.`,
    action: `Add about ${(tenths - 10) * 10}% to your next estimates.`,
  };
}

/** At most three, the most useful first. */
export function adviceFor(f: AdviceFacts): Advice[] {
  const [moved] = [...f.moved].sort((a, b) => b.times - a.times);
  const [over] = [...f.over].sort((a, b) => b.days - a.days);
  const [idle] = f.idlePersonal;
  const [unused] = f.unusedResults;
  return [
    estimates(f.ratios),
    moved && { fact: `“${moved.title}” has moved to a later day ${moved.times} times.`, action: "Split it into smaller steps, or drop it." },
    over && { fact: `“${over.title}” is ${over.days} days over.`, action: "Extend it, or cut it down." },
    idle && { fact: "No time on a personal project in the last 5 working days.", action: `Plan one short session on “${idle}”.` },
    f.noLearning && { fact: "No learning noted on the last 5 days you worked.", action: "Write down one thing you found out, even a small one." },
    unused && { fact: `“${unused}” has a result that is not on your resume.`, action: "Add it from the project page." },
  ]
    .filter((a): a is Advice => !!a)
    .slice(0, 3);
}
