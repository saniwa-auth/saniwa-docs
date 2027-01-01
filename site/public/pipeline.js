import { clearFlow, follow } from "./ui.js";

const pathTo = { spec: ["spec"], dsl: ["spec", "dsl"], quint: ["spec", "dsl", "quint"], code: ["spec", "dsl", "code"] };

export const setUpPipeline = (figure, detail) => {
  const buttons = [...detail.querySelectorAll(".pipeline-tabs [data-pick]")];
  const pictures = [...figure.querySelectorAll("[data-pick]")];
  const routes = [...figure.querySelectorAll("[data-route]")];
  const drawings = [...figure.querySelectorAll("svg.art")];
  const panels = [...detail.querySelectorAll("[data-panel]")];
  const live = detail.querySelector("[data-live]");
  let turn = 0;

  const select = async (stage, animate) => {
    const current = ++turn;
    const path = pathTo[stage];
    const passed = path.slice(1).map((to, i) => `${path[i]}-${to}`);
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.pick === stage));
    for (const picture of pictures) picture.classList.toggle("is-selected", picture.dataset.pick === stage);
    for (const route of routes) route.classList.toggle("is-on", passed.includes(route.dataset.route));
    for (const panel of panels) panel.classList.toggle("is-shown", panel.dataset.panel === stage);
    clearFlow(figure);
    if (!animate) return;
    live.textContent = detail.querySelector(`[data-panel="${stage}"] .panel-text`).textContent;
    for (const drawing of drawings) {
      if (drawing.getBoundingClientRect().width === 0) continue;
      for (const name of passed) {
        const link = drawing.querySelector(`[data-route="${name}"] .c-link`);
        if (current !== turn || !(await follow(link, 600 / passed.length))) return;
      }
    }
  };

  for (const item of [...buttons, ...pictures]) item.addEventListener("click", () => select(item.dataset.pick, true));
  detail.querySelector(".panels").classList.add("swap");
  detail.querySelector(".pipeline-tabs").hidden = false;
  figure.classList.add("is-enhanced");
  detail.classList.add("is-enhanced");
  select("dsl", false);
};
