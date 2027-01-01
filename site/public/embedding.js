import { clearFlow, follow, prefersStill } from "./ui.js";

const interval = 1400;
const playLabel = "再生";

export const setUpEmbedding = (figure, excerpt) => {
  const controls = figure.querySelector(".embedding-controls");
  const buttons = [...controls.querySelectorAll("[data-pick]")];
  const play = controls.querySelector(".embedding-play");
  const pictures = [...figure.querySelectorAll("svg [data-pick]")];
  const notes = [...figure.querySelectorAll("[data-note]")];
  const lines = [...excerpt.querySelectorAll(".line")];
  const live = figure.querySelector("[data-live]");
  let timer = null;

  const select = (stage, animate) => {
    figure.dataset.stage = stage;
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.pick === stage));
    for (const picture of pictures) picture.classList.toggle("is-selected", picture.dataset.pick === stage);
    for (const note of notes) note.classList.toggle("is-shown", note.dataset.note === stage);
    const lit = lines.filter((line) => line.dataset.stage?.split(" ").includes(stage));
    excerpt.classList.toggle("is-focused", lit.length > 0);
    for (const line of lines) line.classList.toggle("is-lit", lit.includes(line));
    // scrollIntoView はページも動かすので、枠の中だけを動かす
    if (lit.length > 0) {
      excerpt.scrollTo({ top: lit[0].offsetTop - lit[0].offsetHeight * 2, left: 0, behavior: animate && !prefersStill() ? "smooth" : "auto" });
    }
    clearFlow(figure);
    if (!animate) return;
    const note = notes.find((item) => item.dataset.note === stage);
    live.textContent = note.textContent.replace(note.querySelector(".case").textContent, "").trim();
    for (const path of figure.querySelectorAll(`[data-route="${stage}"]`)) follow(path, 700);
  };

  const stop = () => {
    window.clearTimeout(timer);
    timer = null;
    play.textContent = playLabel;
  };
  const step = (index) => {
    select(buttons[index].dataset.pick, true);
    timer = window.setTimeout(() => (index + 1 < buttons.length ? step(index + 1) : stop()), interval);
  };
  play.addEventListener("click", () => {
    if (timer !== null) return stop();
    play.textContent = "停止";
    step(0);
  });
  for (const item of [...buttons, ...pictures]) {
    item.addEventListener("click", () => {
      stop();
      select(item.dataset.pick, true);
    });
  }
  new IntersectionObserver((entries) => {
    if (!entries.at(-1).isIntersecting && timer !== null) stop();
  }).observe(figure);
  controls.hidden = false;
  excerpt.classList.add("is-framed");
  figure.classList.add("is-enhanced");
  select("transition", false);
};
