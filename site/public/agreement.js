import { Decision, compare } from "./agreement-state.js";
import { prefersStill } from "./ui.js";

const messages = {
  ja: {
    play: "検証を再生",
    stop: "停止",
    accepted: "証明を受理",
    rejected: "証明を拒否: 型の不一致",
    agreed: "8通りの入力すべてで結果が一致するため、型検査器は証明を受理します。",
    differed: (count) => `8通りの入力のうち${count}通りで結果が異なるため、型検査器は証明を拒否します。`,
    input: (name, { expected, actual, agrees }) => `${name}: 定義は ${expected}、実装は ${actual} を返します。${agrees ? "結果は一致します。" : "結果が異なるため、証明は成立しません。"}`,
  },
  en: {
    play: "Play the check",
    stop: "Stop",
    accepted: "Proof accepted",
    rejected: "Proof rejected: type mismatch",
    agreed: "The results agree for all 8 inputs, so the type checker accepts the proof.",
    differed: (count) => `The results differ for ${count} of 8 inputs, so the type checker rejects the proof.`,
    input: (name, { expected, actual, agrees }) => `${name}: the definition returns ${expected} and the implementation returns ${actual}. ${agrees ? "The results agree." : "The results differ, so the proof does not hold."}`,
  },
}[document.documentElement.lang];

const interval = 750;
const arrival = 450;
const verdictAt = interval * 8 + 300;
const duration = verdictAt + 900;

const ease = (v) => (v < 0.5 ? 2 * v * v : 1 - 2 * (1 - v) ** 2);

const createDot = (svg) => {
  const dot = document.createElementNS(svg.namespaceURI, "circle");
  dot.setAttribute("class", "c-dot");
  dot.setAttribute("r", svg.classList.contains("art-narrow") ? "4" : "6");
  return dot;
};

const createView = (svg) => {
  const all = (selector) => [...svg.querySelectorAll(selector)];
  const cells = all("[data-cell]");
  const lines = all("[data-rule]");
  const verdict = svg.querySelector(".a-verdict");
  const dots = [createDot(svg), createDot(svg)];
  const sourceOf = (side, rule) => lines.find((line) => line.dataset.side === side && line.dataset.rule === rule);
  return {
    cells,
    show: (results, fault) => {
      for (const line of lines.filter(({ dataset }) => dataset.side === "runtime")) {
        line.classList.toggle("is-broken", line.dataset.rule === fault);
        line.querySelector(".a-result").textContent = Decision.withFault(fault)[line.dataset.rule];
      }
      results.forEach(({ actual, agrees }, i) => {
        cells[i].classList.toggle("is-broken", !agrees);
        cells[i].querySelector(".a-actual").textContent = actual;
        cells[i].querySelector(".a-sign").textContent = agrees ? "=" : "≠";
      });
      const accepted = results.every(({ agrees }) => agrees);
      verdict.classList.toggle("is-broken", !accepted);
      verdict.querySelector(".a-verdict-text").textContent = accepted ? messages.accepted : messages.rejected;
    },
    highlight: (index, results) => {
      cells.forEach((cell, i) => cell.classList.toggle("is-selected", i === index));
      for (const line of lines) line.classList.toggle("is-selected", index !== null && line.dataset.rule === results[index].rule);
    },
    draw: (t, results) => {
      const current = Math.floor(t / interval);
      const moving = t - current * interval;
      cells.forEach((cell, i) => cell.classList.toggle("is-waiting", i > current || (i === current && moving < arrival)));
      verdict.classList.toggle("is-waiting", t < verdictAt);
      if (prefersStill() || current >= cells.length || moving >= arrival) {
        for (const dot of dots) dot.remove();
        return;
      }
      const p = ease(moving / arrival);
      const { x, y } = cells[current].dataset;
      ["spec", "runtime"].forEach((side, i) => {
        const from = sourceOf(side, results[current].rule).dataset;
        dots[i].setAttribute("cx", Number(from.x) + (Number(x) - Number(from.x)) * p);
        dots[i].setAttribute("cy", Number(from.y) + (Number(y) - Number(from.y)) * p);
        svg.append(dots[i]);
      });
    },
    finish: () => {
      for (const dot of dots) dot.remove();
      for (const element of [...cells, verdict]) element.classList.remove("is-waiting");
    },
  };
};

export const setUpAgreement = (figure) => {
  const views = [...figure.querySelectorAll("svg.art")].map(createView);
  const faults = [...figure.querySelectorAll("[data-fault]")];
  const button = figure.querySelector(".agreement-play");
  const message = figure.querySelector(".concept-result");
  let fault = "none";
  let selected = null;
  let frame = null;

  const results = () => compare(Decision.withFault(fault));
  const render = () => {
    const current = results();
    const differing = current.filter(({ agrees }) => !agrees).length;
    for (const view of views) {
      view.show(current, fault);
      view.highlight(selected, current);
    }
    for (const option of faults) option.setAttribute("aria-pressed", String(option.dataset.fault === fault));
    figure.classList.toggle("is-broken", selected === null ? differing > 0 : !current[selected].agrees);
    if (selected !== null) message.textContent = messages.input(views[0].cells[selected].getAttribute("aria-label"), current[selected]);
    else message.textContent = differing === 0 ? messages.agreed : messages.differed(differing);
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = null;
    button.textContent = messages.play;
    message.style.visibility = "";
    for (const view of views) view.finish();
    render();
  };
  const play = () => {
    selected = null;
    render();
    const current = results();
    const start = performance.now();
    const step = (now) => {
      const t = Math.max(now - start, 0);
      if (t >= duration) return stop();
      const index = Math.min(Math.floor(t / interval), current.length);
      for (const view of views) {
        view.highlight(index < current.length ? index : null, current);
        view.draw(t, current);
      }
      message.style.visibility = t < verdictAt ? "hidden" : "";
      frame = requestAnimationFrame(step);
    };
    button.textContent = messages.stop;
    frame = requestAnimationFrame(step);
  };
  const interrupt = () => {
    if (frame !== null) stop();
  };

  for (const option of faults) {
    option.addEventListener("click", () => {
      interrupt();
      fault = option.dataset.fault;
      selected = null;
      render();
    });
  }
  for (const view of views) {
    view.cells.forEach((cell, i) => {
      const select = () => {
        interrupt();
        selected = selected === i ? null : i;
        render();
      };
      cell.setAttribute("role", "button");
      cell.setAttribute("tabindex", "0");
      cell.addEventListener("click", select);
      cell.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        select();
      });
    });
  }
  button.addEventListener("click", () => (frame === null ? play() : stop()));
  new IntersectionObserver((entries) => {
    if (!entries.at(-1).isIntersecting) interrupt();
  }).observe(figure);

  figure.querySelector(".agreement-faults").hidden = false;
  message.hidden = false;
  button.hidden = false;
  figure.classList.add("is-ready");
  render();
};
