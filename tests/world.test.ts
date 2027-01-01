import { describe, expect, it } from "vitest";
import {
  findCounterexample,
  maxOperations,
  offenders,
  properties,
  propertyNames,
  ruleNames,
  run,
  Session,
  violation,
  World,
} from "../site/public/world-state.js";

const settings = ["reject_only", "revoke_tokens"] as const;
const broken = [
  { removed: "client", property: "stranger", length: 2 },
  { removed: "used", property: "once", length: 3 },
  { removed: "expiry", property: "expired", length: 4 },
  { removed: "revoke", property: "revoked", length: 3 },
] as const;

const statuses = (setting: string, commands: readonly string[]) =>
  run(World.rules(setting), commands).at(-1)?.after.tokens.map((token) => token.status);

describe.each(settings)("設定 %s", (setting) => {
  it("規則を外さなければ、4つの性質に反例が無い", () => {
    expect(propertyNames).toHaveLength(4);
    expect(propertyNames.map((property) => findCounterexample(World.rules(setting), property))).toEqual([null, null, null, null]);
  });

  it.each(broken)("$removed の規則を外すと $property だけが破れる", ({ removed, property, length }) => {
    const rules = World.rules(setting, removed);
    const found = propertyNames.filter((name) => findCounterexample(rules, name) !== null);
    expect(found).toEqual([property]);

    const path = findCounterexample(rules, property) ?? [];
    expect(path).toHaveLength(length);
    const steps = run(rules, path);
    expect(properties[property](steps)).toBe(false);
    expect(violation(steps, property)).toBe(length - 1);
  });

  it("発行先のクライアントが再提示すると、トークンが失効する", () => {
    expect(statuses(setting, ["issue", "exchange", "exchange"])).toEqual(["revoked"]);
  });

  it("clock が expiresAt に達したコードは期限切れになる", () => {
    const steps = run(World.rules(setting), ["issue", "pass_time", "pass_time", "exchange"]);
    const last = steps.at(-1);
    expect(last?.before.clock).toBe(last?.before.code?.expiresAt);
    expect(last).toMatchObject({ decision: "reject_grant", decidedBy: "expiry", event: "no_event" });
    expect(run(World.rules(setting), ["issue", "pass_time", "exchange"]).at(-1)?.decision).toBe("redeem");
  });
});

describe("使用済みのコードを別のクライアントが提示した場合", () => {
  const commands = ["issue", "exchange", "exchange_other"];

  it("reject_only ではトークンが有効のまま残る", () => {
    expect(statuses("reject_only", commands)).toEqual(["active"]);
  });

  it("revoke_tokens ではトークンが失効する", () => {
    expect(statuses("revoke_tokens", commands)).toEqual(["revoked"]);
  });
});

describe("step", () => {
  it("コードが無い状態の交換と、コードがある状態の発行は no_event になる", () => {
    const [exchange, , again] = run(World.rules(), ["exchange", "issue", "issue"]);
    expect(exchange).toMatchObject({ decision: null, decidedBy: null, event: "no_event" });
    expect(again).toMatchObject({ event: "no_event" });
    expect(again?.after).toBe(again?.before);
  });

  it("外した規則の関門は open になる", () => {
    for (const removed of ruleNames) {
      expect(World.trace(World.rules("reject_only", removed), null)[removed]).toBe("open");
    }
  });

  it("違反したトークンだけを指す", () => {
    const steps = run(World.rules("reject_only", "used"), ["issue", "exchange", "exchange"]);
    expect(offenders(steps, "once")).toEqual([2]);
    expect(offenders(steps, "revoked")).toEqual([]);
  });
});

describe("Session", () => {
  it("初期状態は、コードを発行した直後になる", () => {
    expect(Session.initial()).toEqual({ commands: ["issue"], position: 1, setting: "reject_only", removed: null });
  });

  it("戻った状態から操作すると、以降を捨てて続ける", () => {
    const session = ["exchange", "pass_time"].reduce(Session.perform, Session.initial());
    const next = Session.perform(Session.rewind(session, 1), "exchange_other");
    expect(next.commands).toEqual(["issue", "exchange_other"]);
    expect(next.position).toBe(2);
    expect(session.commands).toEqual(["issue", "exchange", "pass_time"]);
  });

  it(`操作は ${maxOperations} 件までになる`, () => {
    const session = Array.from({ length: 10 }, () => "pass_time").reduce(Session.perform, Session.initial());
    expect(session.commands).toHaveLength(maxOperations);
    expect(Session.full(session)).toBe(true);
    expect(Session.full(Session.rewind(session, 2))).toBe(false);
  });

  it("外せる規則は同時に1つになる", () => {
    const used = Session.toggle(Session.initial(), "used");
    expect(Session.toggle(used, "expiry").removed).toBe("expiry");
    expect(Session.toggle(used, "used").removed).toBeNull();
  });

  it("設定を変えると、同じ操作列の結果が計算し直される", () => {
    const session = ["exchange", "exchange_other"].reduce(Session.perform, Session.initial());
    const changed = Session.configure(session, "revoke_tokens");
    expect(Session.steps(session).at(-1)?.decision).toBe("reject_grant");
    expect(Session.steps(changed).at(-1)?.decision).toBe("report_replay");
  });
});
