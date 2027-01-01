import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Decision, compare, inputs } from "../site/public/agreement-state.js";

const countOfDifferences = (fault: string): number => compare(Decision.withFault(fault)).filter(({ agrees }) => !agrees).length;

describe("saniwa-lyren の一致の検証の図", () => {
  it("誤りがなければ、8通りすべてで一致する", () => {
    expect(inputs).toHaveLength(8);
    expect(countOfDifferences("none")).toBe(0);
  });

  it.each([["lifetime", 1], ["code", 2], ["client", 4]])("%s の誤りは %i 通りの入力で食い違う", (fault, count) => {
    expect(countOfDifferences(fault)).toBe(count);
  });

  it.each(["lyren", "ja/lyren"])("%s のページの図の初期値は、判定の結果と一致する", (path) => {
    const page = readFileSync(new URL(`../site/public/${path}/index.html`, import.meta.url), "utf8");
    const shown = [...page.matchAll(/class="a-code a-actual"[^>]*>([^<]*)</gu)].map(([, value]) => value);
    const expected = compare(Decision.definition).map(({ actual }) => actual);
    expect(shown).toEqual([...expected, ...expected]);
  });
});
