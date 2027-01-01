import { boxIn, clearDots, prefersStill, travel } from "./ui.js";
import {
  checkNames,
  findCounterexample,
  maxOperations,
  offenders,
  propertyNames,
  Session,
  violation,
  World,
} from "./world-state.js";

const messages = {
  ja: {
    play: "全体を再生",
    stop: "停止",
    idle: "操作を選択してください。",
    restarted: "認可コードを発行する前の状態に戻しました。",
    restored: "すべての規則が有効です。4つの性質はすべて成り立ちます。",
    sentenceGap: "",
    rules: {
      client: "発行先のクライアントの確認",
      used: "未使用かの確認",
      expiry: "期限内かの確認",
      revoke: "再提示時のトークン失効",
    },
    removed: (rule, property, count) => `「${rule}」を外すと、最短${count}回の操作で「${property}」が成り立たなくなります。`,
    violated: (property) => `「${property}」が成り立っていません。`,
    holds: "成り立つ",
    fails: "反例あり",
    left: (count) => `残り${count}回`,
    token: (id) => `${id}本目`,
    stranger: "別のクライアント",
    outcome: {
      issued: "認可コードを発行しました。時間を2回進めると期限切れになります。",
      already_issued: "認可コードは発行済みです。状態は変わりません。",
      no_code: "認可コードがまだ発行されていません。状態は変わりません。",
      redeemed: "認可コードをトークンと交換しました。コードは使用済みになります。",
      redeemed_other: "発行先と異なるクライアントが、認可コードをトークンと交換しました。",
      redeemed_again: "使用済みのコードが、もう一度トークンと交換されました。",
      redeemed_expired: "期限切れのコードがトークンと交換され、使用済みになりました。",
      replayed: "使用済みのコードが再び提示されました。要求を拒否し、発行済みのトークンを失効させます。",
      replayed_other: "別のクライアントが使用済みのコードを提示しました。要求を拒否し、発行済みのトークンを失効させます。",
      replayed_kept: "使用済みのコードが再び提示されました。要求を拒否しますが、発行済みのトークンは有効なままです。",
      replayed_other_kept: "別のクライアントが使用済みのコードを提示しました。要求を拒否しますが、発行済みのトークンは有効なままです。",
      rejected_expired: "有効期限を過ぎているため、要求を拒否します。状態は変わりません。",
      rejected_client: "コードの発行先と異なるクライアントのため、要求を拒否します。状態は変わりません。",
      time_left: "時間を進めました。あと1回進めると、コードは期限切れになります。",
      time_expired: "時間を進めました。認可コードは期限切れです。",
      time_used: "時間を進めました。認可コードは使用済みのままです。",
      time_no_code: "時間を進めました。認可コードはまだ発行されていません。",
    },
  },
  en: {
    play: "Play the whole flow",
    stop: "Stop",
    idle: "Select an operation.",
    restarted: "Back to the state before a code is issued.",
    restored: "All rules are in place and all four properties hold.",
    sentenceGap: " ",
    rules: {
      client: "Issued to this client?",
      used: "Unused?",
      expiry: "Not expired?",
      revoke: "Revoke tokens on replay",
    },
    removed: (rule, property, count) => `Without the rule “${rule}”, “${property}” fails in as few as ${count} operations.`,
    violated: (property) => `“${property}” does not hold.`,
    holds: "Holds",
    fails: "Has a counterexample",
    left: (count) => (count === 1 ? "1 step left" : `${count} steps left`),
    token: (id) => `#${id}`,
    stranger: "Another client",
    outcome: {
      issued: "A code was issued. It expires after time advances twice.",
      already_issued: "A code has already been issued. Nothing changes.",
      no_code: "No code has been issued yet. Nothing changes.",
      redeemed: "The code was exchanged for a token and is now used.",
      redeemed_other: "A client the code was not issued to exchanged it for a token.",
      redeemed_again: "The used code was exchanged for a token again.",
      redeemed_expired: "The expired code was exchanged for a token and is now used.",
      replayed: "The used code was presented again. The request is denied and the issued token is revoked.",
      replayed_other: "Another client presented the used code. The request is denied and the issued token is revoked.",
      replayed_kept: "The used code was presented again. The request is denied, but the issued token stays active.",
      replayed_other_kept: "Another client presented the used code. The request is denied, but the issued token stays active.",
      rejected_expired: "The code has expired, so the request is denied. Nothing changes.",
      rejected_client: "The code was not issued to this client, so the request is denied. Nothing changes.",
      time_left: "Time advanced. The code expires after one more step.",
      time_expired: "Time advanced. The code has expired.",
      time_used: "Time advanced. The code stays used.",
      time_no_code: "Time advanced. No code has been issued yet.",
    },
  },
}[document.documentElement.lang];

const leg = 340;
const interval = 900;
const narrowBelow = 42;
const svgNamespace = "http://www.w3.org/2000/svg";

const wait = (ms, signal) =>
  new Promise((resolve) => {
    if (signal.aborted) {
      resolve(false);
      return;
    }
    const abort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve(true);
    }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });

const keyIcon = () => {
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.setAttribute("viewBox", "0 0 32 16");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svgNamespace, "path");
  path.setAttribute("d", "M13,8A5.500,5.500 0 1 1 2,8A5.500,5.500 0 1 1 13,8M13,8H30M25,8V13M29,8V12");
  const slash = document.createElementNS(svgNamespace, "path");
  slash.setAttribute("class", "w-slash");
  slash.setAttribute("d", "M5,15L25,1");
  svg.append(path, slash);
  return svg;
};

const createKey = (id) => {
  const item = document.createElement("li");
  item.className = "w-key";
  const name = document.createElement("span");
  name.textContent = messages.token(id);
  const owner = document.createElement("span");
  owner.className = "w-owner";
  owner.textContent = messages.stranger;
  item.append(keyIcon(), name, owner);
  return item;
};

export const setUpWorld = (figure) => {
  const find = (selector) => figure.querySelector(selector);
  const all = (selector) => [...figure.querySelectorAll(selector)];
  const board = find(".w-board");
  const sheet = find(".w-sheet");
  const states = find(".w-states");
  const gen = find(".w-gen");
  const playButton = find(".w-play");
  const message = find(".w-message");
  const restart = find(".w-restart");
  const operations = all(".w-op");
  const toggles = all(".w-toggle");
  const segments = all("[data-setting]");
  const gates = all("[data-gate]");
  const chips = all("[data-out]");
  const codeNodes = all("[data-code]");
  const tokenNodes = all("[data-token]");
  const cards = all(".w-prop").map((element) => ({
    element,
    property: element.dataset.property,
    name: element.querySelector(".w-prop-name").textContent,
    status: element.querySelector(".w-prop-status"),
    counter: element.querySelector(".w-counter"),
  }));
  const results = all(".w-result");
  const lit = all(".w-doc, .w-in, .w-flow > li, .w-prop, .w-gen, .w-target");
  const keys = new Map();
  const found = new Map();

  let session = Session.initial();
  let notice = null;
  let generation = 0;
  let playback = null;
  let following = true;

  const tags = Array.from({ length: maxOperations }, (_, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "control w-tag";
    item.append(button);
    find(".w-tags").append(item);
    return { item, button, position: index + 1 };
  });

  const operation = (command) => find(`.w-op[data-command="${command}"]`);
  const nameOf = (command) => operation(command).querySelector("span").textContent;

  const brokenBy = (rules) => {
    const id = `${rules.setting} ${rules.removed}`;
    if (!found.has(id)) {
      found.set(id, new Map(propertyNames.map((property) => [property, findCounterexample(rules, property)])));
    }
    return found.get(id);
  };

  const paintControls = (rules) => {
    for (const button of segments) button.setAttribute("aria-pressed", String(button.dataset.setting === rules.setting));
    for (const list of all("[data-effects]")) list.hidden = list.dataset.effects !== rules.setting;
    for (const button of toggles) button.setAttribute("aria-pressed", String(button.dataset.rule === rules.removed));
    for (const button of operations) button.setAttribute("aria-disabled", String(Session.full(session)));
    find(".w-also").hidden = rules.setting !== "revoke_tokens";
  };

  const paintFlow = (rules, step) => {
    const trace = World.trace(rules, step);
    const out = step === null || step.decision === null || step.decision === "redeem" ? null : step.decidedBy;
    for (const gate of gates) {
      const name = gate.dataset.gate;
      gate.dataset.state = trace[name];
      gate.classList.toggle("is-removed", rules.removed === name);
    }
    for (const chip of chips) chip.classList.toggle("is-on", chip.dataset.out === out);
    find(".w-entry").classList.toggle("is-on", step !== null && step.decision !== null);
  };

  const paintCode = (world, steps) => {
    const current = world.code === null ? "none" : world.code.status;
    const violated = violation(steps, "expired") !== null;
    const expired = World.expired(world) || violated;
    for (const node of codeNodes) {
      const here = node.dataset.code === current;
      node.classList.toggle("is-current", here);
      if (here) node.setAttribute("aria-current", "true");
      else node.removeAttribute("aria-current");
    }
    const unused = find('[data-code="unused"]');
    const gauge = unused.querySelector(".w-gauge");
    const left = World.remaining(world);
    gauge.dataset.left = String(left);
    gauge.setAttribute("aria-label", messages.left(left));
    gauge.hidden = expired;
    gauge.classList.toggle("is-idle", current !== "unused");
    unused.querySelector(".w-expired").hidden = !expired;
    unused.classList.toggle("is-expired", expired);
    unused.classList.toggle("is-offending", violated);
  };

  const paintTokens = (world, steps) => {
    const guilty = new Set(propertyNames.flatMap((property) => offenders(steps, property)));
    for (const [id, item] of keys) {
      if (id > world.tokens.length) {
        item.remove();
        keys.delete(id);
      }
    }
    for (const token of world.tokens) {
      if (!keys.has(token.id)) keys.set(token.id, createKey(token.id));
      const item = keys.get(token.id);
      const list = find(`[data-token="${token.status}"] .w-keys`);
      if (item.parentElement !== list) list.append(item);
      item.dataset.status = token.status;
      item.classList.toggle("is-offending", guilty.has(token.id));
      item.querySelector(".w-owner").hidden = token.client === world.code.client;
    }
    for (const node of tokenNodes) {
      node.classList.toggle("is-current", world.tokens.some((token) => token.status === node.dataset.token));
    }
  };

  const paintProperties = (rules, steps) => {
    const broken = brokenBy(rules);
    for (const { element, property, status, counter } of cards) {
      const fails = broken.get(property) !== null;
      element.classList.toggle("is-broken", fails);
      element.classList.toggle("is-violated", violation(steps, property) !== null);
      status.textContent = fails ? messages.fails : messages.holds;
      counter.hidden = !fails;
    }
  };

  const paintTargets = (step) => {
    const text = step === undefined ? "–" : (step.decision ?? step.event);
    for (const result of results) result.textContent = text;
  };

  const paintHistory = () => {
    for (const { item, button, position } of tags) {
      const command = session.commands[position - 1];
      item.hidden = command === undefined;
      if (command === undefined) continue;
      button.textContent = `${position} ${operation(command).dataset.short}`;
      button.setAttribute("aria-label", `${position} ${nameOf(command)}`);
      button.classList.toggle("is-ahead", position > session.position);
      if (position === session.position) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    }
    restart.setAttribute("aria-disabled", String(session.commands.length === 0));
  };

  const sentences = (rules, steps) => {
    const broken = brokenBy(rules);
    const failing = cards.filter(({ property }) => violation(steps, property) !== null);
    if (notice === "restart") return { text: [messages.restarted], bad: false };
    if (notice === "rule") {
      if (rules.removed === null) return { text: [messages.restored], bad: false };
      const text = cards
        .filter(({ property }) => broken.get(property) !== null)
        .map(({ property, name }) => messages.removed(messages.rules[rules.removed], name, broken.get(property).length));
      return { text, bad: true };
    }
    const step = steps.at(-1);
    if (step === undefined) return { text: [messages.idle], bad: false };
    const outcome = messages.outcome[World.outcome(rules, step)];
    return { text: [outcome, ...failing.map(({ name }) => messages.violated(name))], bad: failing.length > 0 };
  };

  const paintMessage = (rules, steps) => {
    const { text, bad } = sentences(rules, steps);
    const next = text.join(messages.sentenceGap);
    if (message.textContent !== next) message.textContent = next;
    message.classList.toggle("is-bad", bad);
  };

  const paint = (stage = "after") => {
    const rules = Session.rules(session);
    const steps = Session.steps(session);
    const settled = stage === "after" ? steps : steps.slice(0, -1);
    const world = settled.at(-1)?.after ?? World.initial();
    paintControls(rules);
    paintFlow(rules, stage === "before" ? null : (steps.at(-1) ?? null));
    paintCode(world, settled);
    paintTokens(world, settled);
    paintProperties(rules, settled);
    paintHistory();
    if (stage !== "after") return;
    paintTargets(steps.at(-1));
    paintMessage(rules, steps);
  };

  const box = (element) => boxIn(board, element);
  const centre = (element) => {
    const { cx, cy } = box(element);
    return [cx, cy];
  };
  const markOf = (name) => centre(find(`[data-gate="${name}"] .w-mark`));
  const chipOf = (name) => centre(find(`[data-out="${name}"]`));
  const codeAt = (name) => centre(find(`[data-code="${name}"]`));
  const tokenAt = (name) => centre(find(`[data-token="${name}"]`));

  const approach = (step) => {
    const from = box(operation(step.command));
    const to = box(sheet);
    const start = from.right <= to.left ? [[from.right, from.cy], [to.left, from.cy]] : [[from.cx, from.top]];
    if (step.command === "issue") return [...start, codeAt("none")];
    if (step.command === "pass_time") return [...start, codeAt("unused")];
    const entry = centre(find(".w-entry .w-mark"));
    if (step.decision === null) return [...start, entry];
    const stop = checkNames.indexOf(step.decidedBy);
    const visited = (stop === -1 ? checkNames : checkNames.slice(0, stop + 1)).map(markOf);
    const end = stop === -1 ? markOf("otherwise") : chipOf(step.decidedBy);
    return [...start, entry, ...visited, end];
  };

  const effect = (step) => {
    if (step.event === "code_issued") return [codeAt("none"), codeAt("unused")];
    if (step.decision === "redeem") return [markOf("otherwise"), codeAt("used"), tokenAt("active")];
    if (step.decision !== "report_replay") return null;
    const from = chipOf(step.decidedBy);
    if (Session.rules(session).removed === "revoke") return [from, markOf("revoke")];
    return [from, markOf("revoke"), tokenAt("active"), tokenAt("revoked")];
  };

  const flash = () => {
    for (const result of results) result.classList.remove("is-fresh");
    void board.offsetWidth;
    for (const result of results) result.classList.add("is-fresh");
  };

  const broadcast = () => {
    flash();
    const blocks = all(".w-block").map(box);
    if (blocks.some(({ top }) => Math.abs(top - blocks[0].top) > 1)) return;
    const source = box(sheet);
    const bus = box(gen);
    for (const block of blocks) {
      travel(board, [[source.cx, source.bottom], [source.cx, bus.cy], [block.cx, bus.cy], [block.cx, block.top]], leg);
    }
  };

  const halt = () => {
    generation += 1;
    clearDots(board);
  };

  const animate = async () => {
    halt();
    const ticket = generation;
    const step = Session.steps(session).at(-1);
    paint("before");
    if (!(await travel(board, approach(step), leg)) || ticket !== generation) return;
    paint("decided");
    const rest = effect(step);
    if (rest !== null && (!(await travel(board, rest, leg)) || ticket !== generation)) return;
    paint();
    broadcast();
  };

  const stop = () => {
    if (playback === null) return;
    const { controller, restore } = playback;
    playback = null;
    controller.abort();
    halt();
    figure.classList.remove("is-playing", "is-demo");
    for (const element of lit) element.classList.remove("is-lit");
    playButton.textContent = messages.play;
    if (restore !== null) ({ session, notice } = restore);
    paint();
  };

  const begin = (restore) => {
    playback = { controller: new AbortController(), restore };
    following = true;
    figure.classList.add("is-playing");
    playButton.textContent = messages.stop;
    return playback.controller.signal;
  };

  const follow = (element) => {
    const narrow = board.clientWidth < narrowBelow * parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (!following || !narrow) return;
    element.scrollIntoView({ block: "center", behavior: prefersStill() ? "auto" : "smooth" });
  };

  const playAll = async () => {
    const signal = begin({ session, notice });
    const light = async (selector, gap) => {
      for (const element of all(selector)) {
        element.classList.add("is-lit");
        if (!(await wait(gap, signal))) return false;
      }
      return true;
    };
    figure.classList.add("is-demo");
    session = Session.demo(session);
    notice = null;
    paint();
    follow(find(".w-top"));
    if (!(await light(".w-doc", 450))) return;
    if (!(await light(".w-in", 750))) return;
    follow(find(".w-flow"));
    if (!(await light(".w-flow > li", 250))) return;
    while (session.position < session.commands.length) {
      session = Session.advance(session);
      follow(states);
      animate();
      if (!(await wait(1100, signal))) return;
    }
    follow(find(".w-props"));
    if (!(await light(".w-prop", 350))) return;
    follow(find(".w-targets"));
    if (!(await light(".w-gen", 750))) return;
    if (!(await light(".w-target", 150))) return;
    if (!(await wait(900, signal))) return;
    stop();
  };

  const replay = async (property) => {
    const path = brokenBy(Session.rules(session)).get(property);
    if (path === null) return;
    const signal = begin(null);
    session = Session.load(session, path);
    notice = null;
    halt();
    paint();
    follow(states);
    if (!(await wait(500, signal))) return;
    while (session.position < session.commands.length) {
      session = Session.advance(session);
      animate();
      if (!(await wait(interval, signal))) return;
    }
    stop();
  };

  const change = (next, reason = null) => {
    stop();
    halt();
    session = next(session);
    notice = reason;
    paint();
  };

  for (const button of operations) {
    button.addEventListener("click", () => {
      stop();
      if (Session.full(session)) return;
      session = Session.perform(session, button.dataset.command);
      notice = null;
      animate();
    });
  }
  for (const button of toggles) {
    button.addEventListener("click", () => change((current) => Session.toggle(current, button.dataset.rule), "rule"));
  }
  for (const button of segments) {
    button.addEventListener("click", () => {
      change((current) => Session.configure(current, button.dataset.setting));
      flash();
    });
  }
  for (const { button, position } of tags) {
    button.addEventListener("click", () => change((current) => Session.rewind(current, position)));
  }
  restart.addEventListener("click", () => {
    if (restart.getAttribute("aria-disabled") === "true") return;
    change(Session.restart, "restart");
  });
  for (const { counter, property } of cards) {
    counter.addEventListener("click", () => {
      stop();
      replay(property);
    });
  }
  playButton.addEventListener("click", () => (playback === null ? playAll() : stop()));

  const release = () => {
    following = false;
  };
  window.addEventListener("wheel", release, { passive: true });
  window.addEventListener("touchmove", release, { passive: true });
  new IntersectionObserver((entries) => {
    if (!entries.at(-1).isIntersecting) stop();
  }).observe(figure);

  for (const element of [playButton, message, find(".w-segments"), find(".w-ops"), find(".w-history"), ...toggles]) {
    element.hidden = false;
  }
  figure.classList.add("is-ready");
  paint();
};
