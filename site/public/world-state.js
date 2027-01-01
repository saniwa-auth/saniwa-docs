const freeze = Object.freeze;

export const commandNames = freeze(["issue", "exchange", "exchange_other", "pass_time"]);
export const gateNames = freeze(["client", "values", "used", "expiry"]);
export const ruleNames = freeze(["client", "used", "expiry", "revoke"]);
export const maxOperations = 8;

const searchDepth = 4;
const lifetime = 2;
const issuedTo = "app";
const presenters = freeze({ exchange: issuedTo, exchange_other: "other" });
const events = freeze({ redeem: "code_exchanged", report_replay: "replay_detected", reject_grant: "no_event" });
const requirements = freeze({
  oauth_2_1: freeze({ redirectUri: "optional", pkce: "required" }),
  oauth_2_0: freeze({ redirectUri: "required", pkce: "conditional" }),
});

const worldOf = (clock, code, tokens) => freeze({ clock, code, tokens: freeze(tokens) });
const codeOf = (client, expiresAt, status) => freeze({ client, expiresAt, status });
const tokenOf = (id, client, status) => freeze({ id, client, status });
const verdict = (decision, decidedBy) => freeze({ decision, decidedBy });

const evolve = freeze({
  code_issued: (world) => worldOf(world.clock, codeOf(issuedTo, world.clock + lifetime, "unused"), world.tokens),
  code_exchanged: (world, rules, presenter) =>
    worldOf(world.clock, codeOf(world.code.client, world.code.expiresAt, "used"), [
      ...world.tokens,
      tokenOf(world.tokens.length + 1, presenter, "active"),
    ]),
  replay_detected: (world, rules) =>
    rules.removed === "revoke"
      ? world
      : worldOf(world.clock, world.code, world.tokens.map((token) => tokenOf(token.id, token.client, "revoked"))),
  time_passed: (world) => worldOf(world.clock + 1, world.code, world.tokens),
  no_event: (world) => world,
});

const decide = (rules, world, presenter) => {
  const { code, clock } = world;
  if (rules.removed !== "client" && presenter !== code.client) return verdict("reject_grant", "client");
  if (rules.removed !== "used" && code.status === "used") return verdict("report_replay", "used");
  if (rules.removed !== "expiry" && clock >= code.expiresAt) return verdict("reject_grant", "expiry");
  return verdict("redeem", "otherwise");
};

const judge = (rules, world, command) => {
  if (command === "issue") return { ...verdict(null, null), event: world.code === null ? "code_issued" : "no_event" };
  if (command === "pass_time") return { ...verdict(null, null), event: "time_passed" };
  if (world.code === null) return { ...verdict(null, null), event: "no_event" };
  const decided = decide(rules, world, presenters[command]);
  return { ...decided, event: events[decided.decision] };
};

const expired = (world) => world.code !== null && world.code.status === "unused" && world.clock >= world.code.expiresAt;
const remaining = (world) => (world.code === null ? 0 : Math.max(world.code.expiresAt - world.clock, 0));

const timeOutcome = (after) => {
  if (after.code === null) return "time_no_code";
  if (after.code.status === "used") return "time_used";
  return expired(after) ? "time_expired" : "time_left";
};

const redeemOutcome = (command, before) => {
  if (command === "exchange_other") return "redeemed_other";
  if (before.code.status === "used") return "redeemed_again";
  return expired(before) ? "redeemed_expired" : "redeemed";
};

const replayOutcome = (rules, command) => {
  if (rules.removed === "revoke") return "replayed_kept";
  return command === "exchange_other" ? "replayed_other" : "replayed";
};

export const World = freeze({
  initial: () => worldOf(0, null, []),
  rules: (setting = "oauth_2_1", removed = null) => freeze({ setting, removed }),
  step: (rules, before, command) => {
    const { decision, decidedBy, event } = judge(rules, before, command);
    const after = evolve[event](before, rules, presenters[command]);
    return freeze({ command, decision, decidedBy, event, before, after });
  },
  requirements: (setting) => requirements[setting],
  expired,
  remaining,
  trace: (rules, step) => {
    const stoppedAt = step === null || step.decidedBy === null ? null : gateNames.indexOf(step.decidedBy);
    const gate = (name) => {
      const index = gateNames.indexOf(name);
      if (rules.removed === name) return "open";
      if (stoppedAt === null) return "idle";
      if (stoppedAt === -1 || index < stoppedAt) return "passed";
      return index === stoppedAt ? "stopped" : "idle";
    };
    const revoke = () => {
      if (rules.removed === "revoke") return "open";
      return step?.event === "replay_detected" ? "fired" : "idle";
    };
    return freeze({
      client: gate("client"),
      values: gate("values"),
      used: gate("used"),
      expiry: gate("expiry"),
      revoke: revoke(),
      otherwise: step?.decision === "redeem" ? "passed" : "idle",
    });
  },
  outcome: (rules, step) => {
    if (step.command === "pass_time") return timeOutcome(step.after);
    if (step.command === "issue") return step.event === "code_issued" ? "issued" : "already_issued";
    if (step.decision === null) return "no_code";
    if (step.decision === "redeem") return redeemOutcome(step.command, step.before);
    if (step.decision === "report_replay") return replayOutcome(rules, step.command);
    return step.decidedBy === "expiry" ? "rejected_expired" : "rejected_client";
  },
});

export const run = (rules, commands) =>
  freeze(
    commands.reduce((steps, command) => [...steps, World.step(rules, steps.at(-1)?.after ?? World.initial(), command)], []),
  );

const presentsExpired = (step) => step.command in presenters && expired(step.before);

export const properties = freeze({
  once: (steps) => steps.filter((step) => step.event === "code_exchanged").length <= 1,
  expired: (steps) => steps.every((step) => !presentsExpired(step) || step.before === step.after),
  stranger: (steps) => steps.every((step) => step.after.tokens.every((token) => token.client === step.after.code.client)),
  revoked: (steps) => {
    const replayed = steps.findIndex((step) => step.event === "replay_detected");
    return replayed === -1 || steps.slice(replayed).every((step) => step.after.tokens.every((token) => token.status === "revoked"));
  },
});

export const propertyNames = freeze(Object.keys(properties));

export const violation = (steps, property) => {
  const index = steps.findIndex((_, i) => !properties[property](steps.slice(0, i + 1)));
  return index === -1 ? null : index;
};

const addedBy = (step) => step.after.tokens.slice(step.before.tokens.length);

const offending = freeze({
  once: (steps) => steps.filter((step) => step.event === "code_exchanged").slice(1).flatMap(addedBy),
  expired: (steps) => steps.filter(presentsExpired).flatMap(addedBy),
  stranger: (steps) => steps.at(-1).after.tokens.filter((token) => token.client !== issuedTo),
  revoked: (steps) => steps.at(-1).after.tokens.filter((token) => token.status === "active"),
});

export const offenders = (steps, property) =>
  freeze(violation(steps, property) === null ? [] : offending[property](steps).map((token) => token.id));

export const findCounterexample = (rules, property) => {
  let paths = [[]];
  for (let length = 1; length <= searchDepth; length += 1) {
    paths = paths.flatMap((path) => commandNames.map((command) => [...path, command]));
    const found = paths.find((path) => !properties[property](run(rules, path)));
    if (found !== undefined) return freeze(found);
  }
  return null;
};

const sessionOf = (commands, position, setting, removed) =>
  freeze({ commands: freeze(commands), position, setting, removed });

const rulesOf = (session) => World.rules(session.setting, session.removed);
const full = (session) => session.position >= maxOperations;
const at = (session, position) => sessionOf([...session.commands], position, session.setting, session.removed);

export const Session = freeze({
  initial: () => sessionOf(["issue"], 1, "oauth_2_1", null),
  rules: rulesOf,
  steps: (session) => run(rulesOf(session), session.commands.slice(0, session.position)),
  full,
  perform: (session, command) =>
    full(session)
      ? session
      : sessionOf([...session.commands.slice(0, session.position), command], session.position + 1, session.setting, session.removed),
  rewind: (session, position) => at(session, Math.min(Math.max(position, 0), session.commands.length)),
  advance: (session) => at(session, Math.min(session.position + 1, session.commands.length)),
  restart: (session) => sessionOf([], 0, session.setting, session.removed),
  load: (session, commands) => sessionOf([...commands], 0, session.setting, session.removed),
  demo: (session) => sessionOf(["issue", "exchange", "exchange"], 0, session.setting, null),
  configure: (session, setting) => sessionOf([...session.commands], session.position, setting, session.removed),
  toggle: (session, rule) =>
    sessionOf([...session.commands], session.position, session.setting, session.removed === rule ? null : rule),
});
