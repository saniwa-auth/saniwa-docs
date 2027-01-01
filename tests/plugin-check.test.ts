import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { demonstration, kindNames, Plugin, Session } from "../site/public/plugin-check-state.js";

const verdicts = [
  ["storage", "postgresql", null],
  ["storage", "dynamodb", null],
  ["storage", "unguarded", "atomic"],
  ["storage", "no_expiry", "issuance"],
  ["authentication", "passkeys", null],
  ["authentication", "passwords", null],
  ["authentication", "no_auth_time", "auth_time"],
  ["authentication", "skips_reauthentication", "max_age"],
  ["interface", "server_rendering", null],
  ["interface", "single_page", null],
  ["interface", "always_login", "prompt_none"],
  ["interface", "skips_consent", "consent"],
] as const;

const connections = (session: ReturnType<typeof Session.initial>) => kindNames.map((kind) => Session.connected(session, kind));

describe("プラグインの型検査", () => {
  it("3種類が、それぞれ4つの実装と2つの要件を持つ", () => {
    expect(kindNames).toEqual(["storage", "authentication", "interface"]);
    expect(kindNames.flatMap((kind) => Plugin.implementations(kind).map((name) => [kind, name]))).toEqual(
      verdicts.map(([kind, name]) => [kind, name]),
    );
    expect(kindNames.map((kind) => Plugin.requirements(kind).length)).toEqual([2, 2, 2]);
  });

  it.each(verdicts)("%s の %s は、満たせない要件が %s", (kind, implementation, unmet) => {
    const check = Plugin.check(kind, implementation);
    expect(check.accepted).toBe(unmet === null);
    expect(check.unmet).toBe(unmet);
    expect(check.results.filter(({ met }) => !met).map(({ requirement }) => requirement)).toEqual(unmet === null ? [] : [unmet]);
  });

  it("初期状態は、3種類とも1番目の実装が接続済み", () => {
    const session = Session.initial();
    expect(session.kind).toBe("storage");
    expect(connections(session)).toEqual(["postgresql", "passkeys", "server_rendering"]);
  });

  it.each(verdicts.filter(([, , unmet]) => unmet !== null))("%s で %s を選ぶと、その種類の接続だけが外れる", (kind, implementation) => {
    const before = Session.initial();
    const after = Session.choose(before, kind, implementation);
    expect(after.kind).toBe(kind);
    expect(connections(after)).toEqual(kindNames.map((name) => (name === kind ? null : Session.connected(before, name))));
    expect(connections(before)).not.toContain(null);
  });

  it("種類を切り替えても、接続は変わらない", () => {
    const chosen = Session.choose(Session.initial(), "storage", "dynamodb");
    const selected = Session.select(chosen, "interface");
    expect(selected.kind).toBe("interface");
    expect(connections(selected)).toEqual(["dynamodb", "passkeys", "server_rendering"]);
  });

  it("再生は、3種類の順に違反と合格を1つずつ見せ、全部接続して終わる", () => {
    expect(demonstration.map(({ kind, implementation }) => [kind, Plugin.check(kind, implementation).accepted])).toEqual(
      kindNames.flatMap((kind) => [
        [kind, false],
        [kind, true],
      ]),
    );
    const end = demonstration.reduce((session, { kind, implementation }) => Session.choose(session, kind, implementation), Session.initial());
    expect(connections(end)).not.toContain(null);
  });
});

describe.each(["ja/lyren", "lyren"])("%s の初期表示", (path) => {
  const page = readFileSync(new URL(`../site/public/${path}/index.html`, import.meta.url), "utf8");
  const figure = /<figure class="plugin-check"[\s\S]*?<\/figure>/u.exec(page)?.[0] ?? "";
  const arts = [...figure.matchAll(/<svg class="art [\s\S]*?\n {12}<\/svg>/gu)].map(([svg]) => svg);
  const values = (source: string, pattern: RegExp) => [...source.matchAll(pattern)].map(([, value = ""]) => value);
  const session = Session.initial();

  it("切り替えと選択肢が、状態と一致する", () => {
    expect(values(figure, /data-kind="([^"]*)"/gu)).toEqual([...kindNames]);
    expect(values(figure, /data-kind="([^"]*)" aria-pressed="true"/gu)).toEqual([session.kind]);
    expect(values(figure, /data-implementation="([^"]*)"/gu)).toEqual(kindNames.flatMap((kind) => [...Plugin.implementations(kind)]));
    expect(values(figure, /data-implementation="([^"]*)"[^>]*aria-pressed="true"/gu)).toEqual(kindNames.map((kind) => session.chosen[kind]));
  });

  it("図が、選択中の種類の要件と接続済みの部品を表示する", () => {
    const name = new RegExp(`data-implementation="${session.chosen[session.kind]}" data-name="([^"]*)"`, "u").exec(figure)?.[1];
    expect(arts).toHaveLength(2);
    for (const art of arts) {
      expect(values(art, /<g data-for="([^"]*)">/gu)).toEqual([session.kind]);
      expect(values(art, /data-requirement="([^"]*)"/gu)).toEqual(kindNames.flatMap((kind) => [...Plugin.requirements(kind)]));
      expect(values(art, /class="p-req is-met" data-requirement="([^"]*)"/gu)).toHaveLength(6);
      expect(values(art, /<g class="p-part" data-part="([^"]*)" transform="[^"]*">/gu)).toEqual([...kindNames]);
    }
    expect(/<p class="p-result" aria-live="polite">([^<]*)<\/p>/u.exec(figure)?.[1]?.startsWith(`${name}:`)).toBe(true);
  });
});
