import { prefersStill } from "./ui.js";

const messages = {
  ja: {
    satisfied: "制約を満たす構成です。",
    violated: "制約に違反する構成です。実装段階でエラーとして検出します。",
    play: "検証の流れを再生",
    stop: "停止",
    separator: "、",
  },
  en: {
    satisfied: "This configuration satisfies the constraints.",
    violated: "This configuration violates a constraint. It is detected as an error during implementation.",
    play: "Play verification flow",
    stop: "Stop",
    separator: ", ",
  },
}[document.documentElement.lang];
const duration = 7400;

const clamp = (v) => Math.min(Math.max(v, 0), 1);
const ease = (v) => (v < 0.5 ? 2 * v * v : 1 - 2 * (1 - v) ** 2);
const span = (t, from, to) => clamp((t - from) / (to - from));
const mix = (a, b, p) => a + (b - a) * p;

const pointsOf = (text) => text.split(" ").map((pair) => pair.split(",").map(Number));

const partPath = (tab, width, height) => {
  const half = height / 2;
  let curves = "";
  for (let i = 1; i < tab.length; i += 3) curves += `C${tab.slice(i, i + 3).join(" ")}`;
  return `M0,${-half}H${width - 8}Q${width},${-half} ${width},${8 - half}V${half - 8}Q${width},${half} ${width - 8},${half}H0V${tab[0][1]}${curves}Z`;
};

const motion = (from, broken, { bad, away }, p) => {
  if (broken) {
    const offset = p < 0.6 ? mix(from.offset, away, ease(span(p, 0, 0.4))) : mix(away, bad, span(p, 0.6, 1) ** 2);
    return { offset, mismatch: mix(from.mismatch, 1, ease(span(p, 0.25, 0.6))) };
  }
  // 形が合わないままの突起がブロックに食い込まないように、戻す前に引き出す
  const back = Math.max(from.offset, from.mismatch * (bad + 12));
  const offset = p < 0.4 ? mix(from.offset, back, ease(span(p, 0, 0.3))) : mix(back, 0, ease(span(p, 0.4, 1)));
  return { offset, mismatch: mix(from.mismatch, 0, ease(span(p, 0, 0.4))) };
};

const createPart = (element, cross) => {
  const { x, y, width, height } = element.dataset;
  const reach = { bad: Number(element.dataset.bad), away: Number(element.dataset.away) };
  const fit = pointsOf(element.dataset.fit);
  const clash = pointsOf(element.dataset.clash);
  const body = element.querySelector(".c-body");
  const value = element.querySelector(".c-value");
  let current = { offset: 0, mismatch: 0 };
  let target = false;
  let frame = 0;
  const draw = (state) => {
    current = state;
    element.setAttribute("transform", `translate(${Number(x) + state.offset} ${y})`);
    const tab = fit.map(([px, py], i) => [mix(px, clash[i][0], state.mismatch), mix(py, clash[i][1], state.mismatch)]);
    body.setAttribute("d", partPath(tab, Number(width), Number(height)));
  };
  const move = (broken) => {
    cancelAnimationFrame(frame);
    const from = current;
    const length = broken ? 450 : 400;
    const start = performance.now();
    const step = (now) => {
      const p = prefersStill() ? 1 : clamp((now - start) / length);
      draw(motion(from, broken, reach, p));
      cross.classList.toggle("is-shown", broken && p === 1);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    cross.classList.remove("is-shown");
    step(start);
  };
  const name = (lines) => {
    const { one, two } = value.dataset;
    if (one === undefined) {
      value.textContent = lines.join("");
      return;
    }
    const left = value.getAttribute("x");
    value.setAttribute("y", lines.length > 1 ? two : one);
    value.replaceChildren(...lines.map((line, i) => {
      const tspan = document.createElementNS(value.namespaceURI, "tspan");
      tspan.setAttribute("x", left);
      tspan.setAttribute("dy", i === 0 ? "0" : "18");
      tspan.textContent = line;
      return tspan;
    }));
  };
  return {
    show: (lines, broken) => {
      name(lines);
      element.classList.toggle("is-broken", broken);
      if (broken !== target) {
        target = broken;
        move(broken);
      }
    },
  };
};

const setUpSelection = (figure) => {
  const result = figure.querySelector(".concept-result");
  const slots = [...figure.querySelectorAll("[data-slot]")].map((element, index) => ({
    element,
    name: element.querySelector(".concept-name").textContent,
    options: [...element.querySelectorAll(".control")],
    parts: [...figure.querySelectorAll(`[data-part="${index}"]`)].map((part) =>
      createPart(part, part.ownerSVGElement.querySelector(`[data-cross="${index}"]`))),
  }));
  const switches = [...figure.querySelectorAll("[data-switch]")];
  const open = (index) => {
    slots.forEach(({ element }, i) => element.classList.toggle("is-open", i === index));
    switches.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
  };
  const show = (selection) => {
    const broken = slots.filter(({ options }, index) => options[selection[index]].dataset.valid === "false");
    slots.forEach((slot, index) => {
      const selected = slot.options[selection[index]];
      const isBroken = broken.includes(slot);
      slot.element.classList.toggle("is-broken", isBroken);
      switches[index].classList.toggle("is-broken", isBroken);
      slot.options.forEach((option) => option.setAttribute("aria-pressed", String(option === selected)));
      const lines = (selected.dataset.lines ?? selected.textContent).split("|");
      for (const part of slot.parts) part.show(lines, isBroken);
    });
    figure.classList.toggle("is-broken", broken.length > 0);
    result.textContent = broken.length === 0 ? messages.satisfied : `${broken.map(({ name }) => name).join(messages.separator)}: ${messages.violated}`;
    return selection;
  };
  let selection = show(slots.map(() => 0));
  slots.forEach(({ element, options }, index) => {
    element.querySelector(".concept-options").hidden = false;
    options.forEach((option, i) => option.addEventListener("click", () => {
      selection = show(selection.with(index, i));
    }));
    for (const part of figure.querySelectorAll(`[data-part="${index}"]`)) {
      part.addEventListener("click", () => {
        // 狭い画面では部品が選択肢の切り替えを兼ねる
        if (part.ownerSVGElement.classList.contains("art-narrow")) open(index);
        else selection = show(selection.with(index, (selection[index] + 1) % options.length));
      });
    }
  });
  switches.forEach((button, i) => button.addEventListener("click", () => open(i)));
  open(0);
  figure.querySelector(".concept-switch").hidden = false;
  result.hidden = false;
};

// t が null のときは完成状態を描く
const createTimeline = (figure) => {
  const all = (selector) => [...figure.querySelectorAll(selector)];
  const requirements = all(".c-req");
  const rules = all(".c-rule");
  const wires = all(".c-wire").map((group) => {
    const path = group.querySelector(".c-link");
    const dot = document.createElementNS(path.namespaceURI, "circle");
    dot.setAttribute("class", "c-dot");
    dot.setAttribute("r", "5");
    return { group, path, dot, index: Number(group.dataset.wire) };
  });
  const steps = all(".c-step");
  const feeds = all(".c-feed");
  const explored = all(".c-node, .c-edge").map((element) => ({
    element,
    at: 3600 + Number(element.dataset.layer) * 400 + Number(element.dataset.order ?? 0) * 90,
  }));
  const checks = all(".c-check");
  const pulses = all(".c-pulse");
  const examples = all(".c-example");

  return (t) => {
    const playing = t !== null;
    const now = playing ? t : duration;
    const still = prefersStill();
    const drawn = (p) => (still ? Number(p > 0) : p);
    const line = (element, p) => {
      element.style.strokeDashoffset = playing ? String(1 - drawn(p)) : "";
    };
    figure.classList.toggle("is-playing", playing);
    for (const element of requirements) element.classList.toggle("is-lit", now >= 300 + Number(element.dataset.req) * 450);
    for (const { group, path, dot, index } of wires) {
      const p = span(now, 1600 + index * 500, 2300 + index * 500);
      group.classList.toggle("is-started", p > 0);
      group.classList.toggle("is-lit", p === 1);
      line(path, ease(p));
      if (playing && !still && p > 0 && p < 1) {
        const { x, y } = path.getPointAtLength(ease(p) * path.getTotalLength());
        dot.setAttribute("cx", x);
        dot.setAttribute("cy", y);
        group.append(dot);
      } else dot.remove();
    }
    for (const element of rules) element.classList.toggle("is-lit", now >= 2300 + Number(element.dataset.rule) * 500);
    for (const group of steps) {
      const p = span(now, 3400, 3600);
      group.classList.toggle("is-lit", p === 1);
      line(group.querySelector(".c-link"), p);
    }
    for (const { element, at } of explored) element.classList.toggle("is-lit", now >= at);
    for (const group of checks) {
      const p = span(now, 5500, 5900);
      group.classList.toggle("is-lit", p > 0);
      line(group.querySelector("path"), p);
    }
    for (const element of examples) element.classList.toggle("is-lit", now >= 3600 && now < 5600);
    for (const group of feeds) {
      const p = span(now, 5900, 6600);
      group.classList.toggle("is-lit", p === 1);
      line(group.querySelector(".c-link"), ease(p));
    }
    for (const element of pulses) {
      const p = span(now, 6500, duration);
      element.style.opacity = playing && p > 0 ? String(still ? 0.35 : 0.35 * Math.sin(Math.PI * p)) : "";
    }
  };
};

const setUpPlayback = (figure) => {
  const button = figure.querySelector(".concept-play");
  const render = createTimeline(figure);
  let frame = null;
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = null;
    button.textContent = messages.play;
    render(null);
  };
  const play = () => {
    const start = performance.now();
    const step = (now) => {
      const t = Math.max(now - start, 0);
      if (t >= duration) return stop();
      render(t);
      frame = requestAnimationFrame(step);
    };
    button.textContent = messages.stop;
    render(0);
    frame = requestAnimationFrame(step);
  };
  button.addEventListener("click", () => (frame === null ? play() : stop()));
  new IntersectionObserver((entries) => {
    if (!entries.at(-1).isIntersecting && frame !== null) stop();
  }).observe(figure);
  button.hidden = false;
};

export const setUpConcept = (figure) => {
  setUpSelection(figure);
  setUpPlayback(figure);
  figure.classList.add("is-ready");
};
