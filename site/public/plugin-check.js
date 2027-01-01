import { prefersStill } from "./ui.js";
import { demonstration, kindNames, Plugin, Session } from "./plugin-check-state.js";

const messages = {
  ja: {
    play: "検査を再生",
    stop: "停止",
    accepted: (name) => `${name}: 型検査に合格しました。すべての要件を満たすため、接続できます。`,
    rejected: (name, requirement) => `${name}: 型検査に失敗しました。「${requirement}」という要件を満たすことを証明できないため、接続できません。`,
    art: "選択したプラグインの実装を Lyren で型検査し、合格した実装だけを OpenID Provider に接続する図。接続済みの実装は",
    none: "ありません",
    separator: "、",
  },
  en: {
    play: "Replay checks",
    stop: "Stop",
    accepted: (name) => `${name}: accepted by the type checker. It meets every requirement and can be connected.`,
    rejected: (name, requirement) =>
      `${name}: rejected by the type checker. “${requirement}” cannot be proved, so it cannot be connected.`,
    art: "The selected plugin implementation is checked by the Lyren type checker, and only an accepted implementation is connected to the OpenID Provider. Connected: ",
    none: "none",
    separator: ", ",
  },
}[document.documentElement.lang];

const duration = 1800;
const pause = 1300;
const svgNamespace = "http://www.w3.org/2000/svg";
const scanStarts = [400, 800];

const layouts = {
  wide: {
    start: [196, 214],
    checked: [264, 214],
    returned: [228, 214],
    approach: { storage: [454, 118], authentication: [454, 214], interface: [454, 310] },
    slot: { storage: [480, 118], authentication: [480, 214], interface: [480, 310] },
    scan: (index, p) => `M${212 + 236 * p},${[124, 184][index]}V${[244, 304][index]}`,
    steps: { left: 16, width: 160, height: 30, gap: 14, middle: 219 },
    name: { middle: 114, step: 16 },
    part: { middle: 5, step: 16 },
  },
  narrow: {
    start: [170, 150],
    checked: [170, 334],
    returned: [68, 334],
    approach: { storage: [58, 446], authentication: [170, 446], interface: [282, 446] },
    slot: { storage: [58, 470], authentication: [170, 470], interface: [282, 470] },
    scan: (index, p) => `M${6 + 328 * p},${[248, 302][index]}V${[366, 420][index]}`,
    steps: { left: 60, width: 220, height: 22, gap: 8, middle: 90 },
    name: null,
    part: { middle: 4, step: 14 },
  },
};

const clamp = (v) => Math.min(Math.max(v, 0), 1);
const ease = (v) => (v < 0.5 ? 2 * v * v : 1 - 2 * (1 - v) ** 2);
const span = (t, from, to) => clamp((t - from) / (to - from));
const between = ([x1, y1], [x2, y2], p) => [x1 + (x2 - x1) * ease(p), y1 + (y2 - y1) * ease(p)];

const positionAt = (layout, kind, accepted, t) => {
  if (t < scanStarts[0]) return between(layout.start, layout.checked, span(t, 0, scanStarts[0]));
  if (t < 1200) return layout.checked;
  if (!accepted) return between(layout.checked, layout.returned, span(t, 1350, duration));
  if (t < 1550) return between(layout.checked, layout.approach[kind], span(t, 1200, 1550));
  return between(layout.approach[kind], layout.slot[kind], span(t, 1550, duration));
};

const create = (name, attributes) => {
  const element = document.createElementNS(svgNamespace, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
};

const setLines = (text, values, { middle, step }) => {
  const x = text.getAttribute("x");
  text.setAttribute("y", middle - ((values.length - 1) * step) / 2);
  text.replaceChildren(
    ...values.map((value, i) => {
      const tspan = create("tspan", { x, dy: i === 0 ? 0 : step });
      tspan.textContent = value;
      return tspan;
    }),
  );
};

const drawSteps = (group, names, { left, width, height, gap, middle }) => {
  const top = middle - (names.length * height + (names.length - 1) * gap) / 2;
  const centre = left + width / 2;
  group.replaceChildren(
    ...names.flatMap((name, i) => {
      const y = top + i * (height + gap);
      const fault = name.startsWith("!") ? " is-fault" : "";
      const step = create("g", { class: `p-step${fault}` });
      const label = create("text", { x: centre, y: y + height / 2 + 4, "text-anchor": "middle" });
      label.textContent = name.replace("!", "");
      step.append(create("rect", { x: left, y, width, height, rx: 5 }), label);
      if (i === 0) return [step];
      const d = `M${centre},${y - gap}V${y - 1}M${centre - 3},${y - 4}L${centre},${y - 1}L${centre + 3},${y - 4}`;
      return [create("path", { class: `p-arrow${fault}`, d }), step];
    }),
  );
};

const createArt = (svg) => {
  const layout = layouts[svg.dataset.layout];
  const find = (selector) => svg.querySelector(selector);
  const all = (selector) => [...svg.querySelectorAll(selector)];
  const beam = find(".p-beam");
  const barrier = find(".p-barrier");
  const implementationGroup = find(".p-impl");
  const implementationName = find(".p-impl-name");
  const stepGroup = find(".p-steps");
  const parts = Object.fromEntries(kindNames.map((kind) => [kind, find(`[data-part="${kind}"]`)]));

  const paintSelection = (session, option) => {
    const { kind } = session;
    for (const group of all("[data-for]")) group.toggleAttribute("hidden", group.dataset.for !== kind);
    const selected = option(kind, session.chosen[kind]);
    if (layout.name === null) implementationName.textContent = selected.dataset.name;
    else setLines(implementationName, selected.dataset.lines.split("|"), layout.name);
    drawSteps(stepGroup, selected.dataset.steps.split("|"), layout.steps);
    for (const other of kindNames) {
      setLines(parts[other].querySelector("text"), option(other, session.chosen[other]).dataset.lines.split("|"), layout.part);
    }
  };

  const paintCheck = (session, t) => {
    const now = t ?? duration;
    const { kind } = session;
    const check = Plugin.check(kind, session.chosen[kind]);
    const rows = all(`[data-for="${kind}"] .p-req`);
    check.results.forEach(({ requirement, met }, index) => {
      const row = rows.find((element) => element.dataset.requirement === requirement);
      const marked = scanStarts[index] + 160;
      const drawn = prefersStill() ? Number(now >= marked) : span(now, marked, marked + 240);
      row.classList.toggle("is-lit", now >= scanStarts[index] && now < scanStarts[index] + 400);
      row.classList.toggle("is-met", now >= marked && met);
      row.classList.toggle("is-unmet", now >= marked && !met);
      for (const mark of row.querySelectorAll(".p-tick, .p-cross")) mark.style.strokeDashoffset = String(1 - drawn);
    });

    const scanning = scanStarts.findIndex((start) => now >= start && now < start + 400);
    const beaming = scanning !== -1 && !prefersStill();
    beam.toggleAttribute("hidden", !beaming);
    if (beaming) beam.setAttribute("d", layout.scan(scanning, span(now, scanStarts[scanning], scanStarts[scanning] + 400)));

    const rejected = now >= 1200 && !check.accepted;
    barrier.toggleAttribute("hidden", !rejected);
    implementationGroup.classList.toggle("is-broken", rejected);

    for (const other of kindNames) {
      const part = parts[other];
      const current = other === kind;
      part.toggleAttribute("hidden", !current && Session.connected(session, other) === null);
      const [x, y] = current ? positionAt(layout, kind, check.accepted, prefersStill() ? duration : now) : layout.slot[other];
      part.setAttribute("transform", `translate(${x} ${y})`);
      part.style.opacity = current ? String(prefersStill() ? 1 : span(now, 0, 200)) : "";
      part.classList.toggle("is-broken", current && rejected);
    }
  };

  return { element: svg, paintSelection, paintCheck };
};

export const setUpPluginCheck = (figure) => {
  const all = (selector) => [...figure.querySelectorAll(selector)];
  const switches = all("[data-kind]");
  const groups = all("[data-options]");
  const options = all("[data-implementation]");
  const result = figure.querySelector(".p-result");
  const playButton = figure.querySelector(".p-play");
  const arts = all(".p-art").map(createArt);

  const option = (kind, implementation) =>
    figure.querySelector(`[data-options="${kind}"] [data-implementation="${implementation}"]`);
  const requirementName = (kind, requirement) =>
    figure.querySelector(`[data-for="${kind}"] [data-requirement="${requirement}"]`).dataset.name;

  let session = Session.initial();
  let frame = null;
  let playback = null;

  const describe = () => {
    const names = kindNames
      .map((kind) => [kind, Session.connected(session, kind)])
      .filter(([, implementation]) => implementation !== null)
      .map(([kind, implementation]) => option(kind, implementation).dataset.name);
    return messages.art + (names.length === 0 ? messages.none : names.join(messages.separator));
  };

  const paintSelection = () => {
    const { kind } = session;
    for (const button of switches) {
      button.setAttribute("aria-pressed", String(button.dataset.kind === kind));
      button.classList.toggle("is-broken", Session.connected(session, button.dataset.kind) === null);
    }
    for (const group of groups) group.hidden = group.dataset.options !== kind;
    for (const button of options) {
      const owner = button.parentElement.dataset.options;
      const pressed = session.chosen[owner] === button.dataset.implementation;
      button.setAttribute("aria-pressed", String(pressed));
      button.classList.toggle("is-broken", pressed && Session.connected(session, owner) === null);
    }
    for (const art of arts) art.paintSelection(session, option);
  };

  const paintResult = () => {
    const { kind } = session;
    const chosen = session.chosen[kind];
    const check = Plugin.check(kind, chosen);
    const { name } = option(kind, chosen).dataset;
    const text = check.accepted ? messages.accepted(name) : messages.rejected(name, requirementName(kind, check.unmet));
    if (result.textContent !== text) result.textContent = text;
    figure.classList.toggle("is-rejected", !check.accepted);
    for (const art of arts) art.element.setAttribute("aria-label", describe());
  };

  const settle = () => {
    cancelAnimationFrame(frame);
    frame = null;
    for (const art of arts) art.paintCheck(session, null);
    paintResult();
  };

  const run = () => {
    cancelAnimationFrame(frame);
    paintSelection();
    if (prefersStill()) {
      settle();
      return;
    }
    result.textContent = "";
    const start = performance.now();
    const step = (now) => {
      const t = Math.max(now - start, 0);
      if (t >= duration) {
        settle();
        return;
      }
      for (const art of arts) art.paintCheck(session, t);
      frame = requestAnimationFrame(step);
    };
    step(start);
  };

  const show = (next) => {
    session = next;
    paintSelection();
    settle();
  };

  const stop = () => {
    if (playback === null) return;
    const { timer, restore } = playback;
    playback = null;
    clearTimeout(timer);
    playButton.textContent = messages.play;
    show(restore);
  };

  const advance = (index) => {
    const next = demonstration[index];
    if (next === undefined) {
      stop();
      return;
    }
    session = Session.choose(session, next.kind, next.implementation);
    run();
    playback = { ...playback, timer: setTimeout(() => advance(index + 1), duration + pause) };
  };

  for (const button of switches) {
    button.addEventListener("click", () => {
      stop();
      show(Session.select(session, button.dataset.kind));
    });
  }
  for (const button of options) {
    button.addEventListener("click", () => {
      stop();
      session = Session.choose(session, button.parentElement.dataset.options, button.dataset.implementation);
      run();
    });
  }
  playButton.addEventListener("click", () => {
    if (playback !== null) {
      stop();
      return;
    }
    playback = { timer: undefined, restore: session };
    playButton.textContent = messages.stop;
    advance(0);
  });
  new IntersectionObserver((entries) => {
    if (entries.at(-1).isIntersecting) return;
    stop();
    if (frame !== null) settle();
  }).observe(figure);

  for (const element of [playButton, figure.querySelector(".p-switch")]) element.hidden = false;
  figure.classList.add("is-ready");
  show(session);
};
