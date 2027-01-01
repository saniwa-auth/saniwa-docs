import { simulation } from "./simulation.js";
import { createMachine } from "./simulator-diagram.js";
import { Run, scenarios } from "./simulator-state.js";

const machineSpecs = [
  { key: "session", title: "ログインセッション", states: [["SignedOut", "未ログイン"], ["SignedIn", "ログイン中"]], bad: [] },
  { key: "request", title: "認可リクエスト", states: [["None", "なし"], ["Pending", "処理中"], ["Issued", "認可コード発行済み"], ["Failed", "失敗"]], bad: ["Failed"] },
  { key: "code", title: "認可コード", states: [["None", "なし"], ["Issued", "未使用"], ["Used", "使用済み"]], bad: [] },
  { key: "token", title: "アクセストークン", states: [["None", "なし"], ["Active", "有効"], ["Revoked", "無効"]], bad: ["Revoked"] },
];

const functionNames = {
  startRequest: "startRequestAction",
  login: "loginAction",
  consent: "consentAction",
  complete: "completeAction",
  exchange: "exchangeAction",
  exchangeWrongVerifier: "exchangeAction",
  exchangeOtherClient: "exchangeAction",
  cancel: "cancelAction",
  logout: "logoutAction",
};

const sentences = {
  Applied: "正常に処理され、状態が更新されました。",
  AppliedWithError: "エラーが返され、状態も更新されました。",
  Refused: "エラーが返されました。状態は更新されません。",
  NotApplicable: "この状態では実行できない操作です。状態は更新されません。",
  Elapsed: "時間が経過し、認可コードの有効期限が切れました。",
};

const errorSentences = {
  NotNextOperation: "先に別の操作が必要です。",
  NotPending: "認可リクエストは処理中ではありません。",
  InvalidGrant: "認可コードの検証に失敗しました。",
  CodeReplayed: "使用済みの認可コードが送信されました。",
};

const sentenceOf = (table, step) =>
  step.outcome === "Elapsed" && table.states[step.from].code === "None" ? "時間が経過しました。" : sentences[step.outcome];

const edgesOf = (table, key) =>
  new Set(table.transitions.flatMap((row, from) => row.flatMap((entry) => {
    if (entry === null) return [];
    const before = table.states[from][key];
    const after = table.states[entry.to][key];
    return before === after ? [] : [`${before}>${after}`];
  })));

export const setUpSimulator = (root) => {
  const table = simulation;
  const panel = root.querySelector(".sim");
  const fallback = root.querySelector(".sim-static");
  const narrow = window.matchMedia("(max-width: 39.99rem)");
  const createMachines = () => machineSpecs.map((spec) => {
    const host = panel.querySelector(`[data-machine="${spec.key}"]`);
    return { key: spec.key, ...createMachine(host, spec, edgesOf(table, spec.key), narrow.matches) };
  });
  let machines = createMachines();
  const scenarioButtons = [...panel.querySelectorAll("[data-scenario]")];
  const operationButtons = [...panel.querySelectorAll("[data-operation]")];
  const player = (name) => panel.querySelector(`[data-player="${name}"]`);
  const history = panel.querySelector(".sim-history ol");
  const fold = panel.querySelector(".sim-history");
  const result = panel.querySelector(".sim-result");
  const live = panel.querySelector("[data-live]");
  const replayNote = fallback.querySelector("#stage-second p").textContent;
  const notes = Object.keys(scenarios).map((name) => {
    const note = document.createElement("p");
    note.textContent = name === "reuse" ? replayNote : "";
    panel.querySelector(".sim-notes").append(note);
    return [name, note];
  });
  const labelOf = (operation) => operationButtons.find((button) => button.dataset.operation === operation).textContent;
  const nameOf = (operation) => functionNames[operation] ?? labelOf(operation);
  let run = Run.start("free");
  let timer;
  let turn = 0;

  const showMachines = (state) => {
    for (const machine of machines) machine.show(state[machine.key], machine.key === "code" && state.codeExpired);
  };

  const renderDiagram = async (previous, step) => {
    const current = ++turn;
    const state = table.states[Run.stateAt(table, run)];
    for (const machine of machines) machine.rest();
    if (step === null) {
      showMachines(state);
      return;
    }
    const before = table.states[previous];
    showMachines(before);
    const done = await Promise.all(machines.map((machine) =>
      before[machine.key] === state[machine.key] ? true : machine.take(before[machine.key], state[machine.key])));
    if (current === turn && done.every(Boolean)) showMachines(state);
  };

  const revealCurrent = () => {
    const current = history.querySelectorAll("button")[Math.max(run.cursor - 1, 0)];
    if (current === undefined) return;
    const frame = history.getBoundingClientRect();
    const box = current.getBoundingClientRect();
    if (box.bottom > frame.bottom) history.scrollTop += box.bottom - frame.bottom + 4;
    else if (box.top < frame.top) history.scrollTop -= frame.top - box.top + 4;
  };

  const renderHistory = () => {
    const focused = [...history.querySelectorAll("button")].indexOf(document.activeElement);
    history.replaceChildren(...run.history.map((step, i) => {
      const item = document.createElement("li");
      item.classList.toggle("is-ahead", i >= run.cursor);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "control";
      const name = document.createElement("code");
      name.textContent = nameOf(step.operation);
      const outcome = document.createElement("code");
      outcome.textContent = step.outcome;
      button.append(name, " ", outcome);
      if (i === run.cursor - 1) button.setAttribute("aria-current", "step");
      button.addEventListener("click", () => update(Run.jump(run, i + 1)));
      item.append(button);
      return item;
    }));
    const buttons = [...history.querySelectorAll("button")];
    if (focused >= 0) buttons[Math.min(focused, buttons.length - 1)]?.focus({ preventScroll: true });
    revealCurrent();
  };

  // 狭い画面では実行できない操作が隠れるので、フォーカスを次の操作か結果欄へ移す
  const keepFocus = (suggested) => {
    const focused = document.activeElement;
    if (!narrow.matches || !operationButtons.includes(focused) || focused.getAttribute("aria-disabled") !== "true") return;
    const usable = operationButtons.filter((button) => button.getAttribute("aria-disabled") !== "true");
    const next = usable.find((button) => button.dataset.operation === suggested) ?? usable[0] ?? result;
    next.focus({ preventScroll: true });
  };

  const renderControls = () => {
    const suggested = Run.suggested(table, run);
    for (const button of scenarioButtons) button.setAttribute("aria-pressed", String(button.dataset.scenario === run.scenario));
    for (const [name, note] of notes) note.classList.toggle("is-shown", name === run.scenario);
    for (const button of operationButtons) {
      const disabled = Run.entryOf(table, run, button.dataset.operation) === null;
      button.setAttribute("aria-disabled", String(disabled));
      if (!disabled && button.dataset.operation === suggested) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    }
    keepFocus(suggested);
    const total = Run.total(run);
    player("play").textContent = run.playing ? "一時停止" : "再生";
    player("play").setAttribute("aria-disabled", String(total === 0));
    player("back").setAttribute("aria-disabled", String(run.cursor === 0));
    player("forward").setAttribute("aria-disabled", String(!Run.canForward(table, run)));
    player("reset").setAttribute("aria-disabled", String(run.history.length === 0));
    panel.querySelector(".sim-count").textContent = `${run.cursor} / ${total}`;
  };

  const renderResult = (announce) => {
    const step = run.cursor === 0 ? null : run.history[run.cursor - 1];
    panel.querySelector("[data-outcome]").textContent = step?.outcome ?? "";
    panel.querySelector("[data-error]").textContent = step?.error ?? "";
    const sentence = step === null ? "" : sentenceOf(table, step);
    panel.querySelector("[data-sentence]").textContent = `${sentence}${errorSentences[step?.error] ?? ""}`;
    if (announce && step !== null) {
      const error = step.error === null ? "" : ` ${step.error}`;
      live.textContent = `${nameOf(step.operation)} ${step.outcome}${error}: ${sentence}`;
    }
  };

  const update = (next) => {
    const previous = run;
    run = next;
    window.clearTimeout(timer);
    renderControls();
    if (previous.history !== next.history || previous.cursor !== next.cursor) {
      const advanced = next.cursor === previous.cursor + 1 ? next.history[next.cursor - 1] : null;
      renderDiagram(Run.stateAt(table, previous), advanced);
      renderHistory();
      renderResult(true);
    }
    if (run.playing) timer = window.setTimeout(() => update(Run.forward(table, run)), 1400);
  };

  const on = (button, act) => button.addEventListener("click", (event) => {
    if (button.getAttribute("aria-disabled") !== "true") act(event);
  });
  for (const button of scenarioButtons) on(button, () => update(Run.choose(run, button.dataset.scenario)));
  // 狭い画面では実行した操作が隠れて別の操作に入れ替わるので、長押しと連打で続けて実行しない
  for (const button of operationButtons) {
    on(button, (event) => {
      if (!narrow.matches || event.detail <= 1) update(Run.perform(table, run, button.dataset.operation));
    });
    button.addEventListener("keydown", (event) => {
      if (narrow.matches && event.repeat && event.key === "Enter") event.preventDefault();
    });
  }
  on(player("play"), () => update(run.playing ? Run.pause(run) : Run.play(run)));
  on(player("back"), () => update(Run.back(run)));
  on(player("forward"), () => update(Run.forward(table, Run.pause(run))));
  on(player("reset"), () => update(Run.reset(run)));

  const arrange = () => {
    fold.open = !narrow.matches;
    fold.querySelector("summary").tabIndex = narrow.matches ? 0 : -1;
  };
  narrow.addEventListener("change", () => {
    arrange();
    machines = createMachines();
    showMachines(table.states[Run.stateAt(table, run)]);
  });
  arrange();
  // 閉じている間は位置を測れないので、開いたときに現在の項目まで送る
  fold.addEventListener("toggle", () => {
    if (fold.open) revealCurrent();
  });
  fallback.hidden = true;
  panel.hidden = false;
  root.classList.add("is-enhanced");
  renderControls();
  showMachines(table.states[table.initial]);
};
