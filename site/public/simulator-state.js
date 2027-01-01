const login = ["startRequest", "login", "consent", "complete", "exchange"];

export const scenarios = Object.freeze({
  free: Object.freeze([]),
  login: Object.freeze(login),
  reuse: Object.freeze([...login, "exchange"]),
  leak: Object.freeze(["startRequest", "login", "consent", "complete", "exchangeWrongVerifier", "exchange"]),
});

const make = (scenario, history, cursor, playing) => Object.freeze({ scenario, history: Object.freeze(history), cursor, playing });

const stateAt = (table, run) => (run.cursor === 0 ? table.initial : run.history[run.cursor - 1].to);

const entryOf = (table, run, operation) => table.transitions[stateAt(table, run)][table.operations.indexOf(operation)] ?? null;

const planned = (run) => (run.cursor < run.history.length ? run.history[run.cursor].operation : scenarios[run.scenario][run.cursor] ?? null);

const total = (run) => Math.max(run.history.length, scenarios[run.scenario].length);

const apply = (table, run, operation) => {
  const entry = entryOf(table, run, operation);
  if (entry === null) return run;
  const step = Object.freeze({ operation, from: stateAt(table, run), ...entry });
  return make(run.scenario, [...run.history.slice(0, run.cursor), step], run.cursor + 1, run.playing);
};

export const Run = Object.freeze({
  start: (scenario) => make(scenario, [], 0, scenarios[scenario].length > 0),
  stateAt,
  entryOf,
  total,
  canForward: (table, run) => run.cursor < run.history.length || (planned(run) !== null && entryOf(table, run, planned(run)) !== null),
  perform: (table, run, operation) => {
    const next = apply(table, run, operation);
    return next === run ? run : make("free", next.history, next.cursor, false);
  },
  forward: (table, run) => {
    if (run.cursor < run.history.length) return make(run.scenario, run.history, run.cursor + 1, run.playing && run.cursor + 1 < total(run));
    const operation = planned(run);
    const next = operation === null ? run : apply(table, run, operation);
    return next === run ? Run.pause(run) : make(next.scenario, next.history, next.cursor, next.playing && next.cursor < total(next));
  },
  back: (run) => (run.cursor === 0 ? run : make(run.scenario, run.history, run.cursor - 1, false)),
  jump: (run, cursor) => make(run.scenario, run.history, cursor, false),
  choose: (run, scenario) => (scenario === "free" ? make("free", run.history.slice(0, run.cursor), run.cursor, false) : Run.start(scenario)),
  reset: (run) => make(run.scenario, [], 0, false),
  play: (run) => make(run.scenario, run.history, run.cursor >= total(run) ? 0 : run.cursor, true),
  pause: (run) => (run.playing ? make(run.scenario, run.history, run.cursor, false) : run),
  // 画面の印に使う。操作の可否は遷移表だけで決まる
  suggested: (table, run) => {
    if (run.scenario !== "free") return planned(run);
    const state = table.states[stateAt(table, run)];
    if (state.waitingFor !== null) return state.waitingFor;
    if (state.code === "Issued" && !state.codeExpired && state.token === "None") return "exchange";
    return state.request === "None" ? "startRequest" : null;
  },
});
