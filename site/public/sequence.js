import { Playback } from "./sequence-state.js";
import { boxIn, clearDots, prefersStill, toButton, travel } from "./ui.js";

const travelTime = 600;
const messages = {
  ja: { play: "再生", pause: "一時停止", perCharacter: 70, longest: 8000 },
  en: { play: "Play", pause: "Pause", perCharacter: 55, longest: 18000 },
}[document.documentElement.lang];

const createFold = (bubble, narrow) => {
  const title = bubble.querySelector(".bubble-title");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "bubble-toggle";
  let pinned = false;
  const show = (open) => {
    bubble.classList.toggle("is-open", open);
    button.setAttribute("aria-expanded", String(open));
  };
  const arrange = () => {
    if (narrow.matches && !button.isConnected) {
      button.append(...title.childNodes);
      title.append(button);
    } else if (!narrow.matches && button.isConnected) {
      title.append(...button.childNodes);
      button.remove();
    }
  };
  button.addEventListener("click", () => {
    pinned = !bubble.classList.contains("is-open");
    show(pinned);
  });
  narrow.addEventListener("change", arrange);
  arrange();
  show(false);
  return { reach: (current) => show(pinned || current) };
};

export const setUpSequence = (figure) => {
  const board = figure.querySelector(".seq-board");
  const steps = [...board.querySelectorAll(".step")];
  const controls = figure.querySelector(".seq-controls");
  const control = (action) => controls.querySelector(`[data-action="${action}"]`);
  const count = controls.querySelector(".seq-count");
  const bar = controls.querySelector(".seq-bar span");
  const live = figure.querySelector("[data-live]");
  const narrow = window.matchMedia("(max-width: 39.99rem)");
  const folds = steps.map((step) => {
    const bubble = step.querySelector(".bubble");
    return bubble === null ? null : createFold(bubble, narrow);
  });
  let playback = Playback.overview();
  let following = false;
  let timer;
  let turn = 0;

  // 固定表示の見出しに隠れないように、必要なときだけページを送る
  const reveal = (step) => {
    const parties = figure.querySelector(".parties");
    const covered = getComputedStyle(parties).position === "sticky" ? controls.offsetHeight + parties.offsetHeight : controls.offsetHeight;
    const box = step.getBoundingClientRect();
    if (box.top >= covered + 8 && box.bottom <= window.innerHeight - 8) return;
    const room = window.innerHeight - covered;
    const margin = Math.max((room - box.height) / 3, 8);
    window.scrollBy({ top: box.top - covered - margin, behavior: prefersStill() ? "auto" : "smooth" });
  };

  const arrowPath = (step) => {
    const arrow = step.querySelector(".arrow");
    const box = boxIn(board, arrow);
    const ends = [[box.left, box.cy], [box.right, box.cy]];
    return arrow.classList.contains("back") ? ends.reverse() : ends;
  };

  const schedule = (step) => {
    const bubble = step.querySelector(".bubble");
    const reading = bubble === null ? 1500 : Math.min(Math.max(bubble.textContent.trim().length * messages.perCharacter, 3000), messages.longest);
    timer = window.setTimeout(() => apply(Playback.advance(playback, steps.length)), reading);
  };

  const label = () => {
    control("play").textContent = playback.playing ? messages.pause : messages.play;
    control("prev").setAttribute("aria-disabled", String(playback.step === null || playback.step === 0));
    control("next").setAttribute("aria-disabled", String(playback.step === steps.length - 1));
    control("overview").setAttribute("aria-disabled", String(playback.step === null));
    const position = playback.step === null ? 0 : playback.step + 1;
    count.textContent = `${position} / ${steps.length}`;
    bar.style.transform = `scaleX(${position / steps.length})`;
  };

  const arrive = (step) => {
    step.classList.add("is-arrived");
    if (following) reveal(step);
    if (playback.playing) schedule(step);
  };

  const apply = async (next) => {
    const previous = playback;
    playback = next;
    window.clearTimeout(timer);
    label();
    // 一時停止だけなら、表示中の段階はそのままにする
    if (previous.step === next.step && previous.playing && !next.playing) return;
    const current = ++turn;
    clearDots(board);
    figure.classList.toggle("is-stepping", next.step !== null);
    steps.forEach((step, i) => {
      step.classList.toggle("is-current", i === next.step);
      step.classList.remove("is-arrived");
      folds[i]?.reach(i === next.step);
      const button = step.querySelector(".msg-label");
      if (i === next.step) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    });
    if (next.step === null) return;
    const step = steps[next.step];
    const route = step.querySelector(".route").textContent;
    const name = step.querySelector(".msg-name").lastChild.textContent.trim();
    live.textContent = `${next.step + 1} / ${steps.length} ${route}: ${name}`;
    if (following) reveal(step);
    const arrived = await travel(board, arrowPath(step), travelTime);
    if (arrived && current === turn) arrive(step);
  };

  steps.forEach((step, i) => {
    const button = toButton(step.querySelector(".msg-label"));
    step.querySelector(".msg").addEventListener("click", () => {
      following = false;
      const top = step.getBoundingClientRect().top;
      apply(Playback.jump(i));
      // 上の吹き出しが閉じても、押した段階が指の位置に残るようにする
      window.scrollBy({ top: step.getBoundingClientRect().top - top, behavior: "instant" });
    });
    button.setAttribute("aria-describedby", `sequence-route-${i}`);
    step.querySelector(".route").id = `sequence-route-${i}`;
  });
  const actions = {
    play: () => {
      following = !playback.playing;
      apply(playback.playing ? Playback.pause(playback) : Playback.play(playback, steps.length));
    },
    prev: () => {
      following = true;
      apply(Playback.previous(playback));
    },
    next: () => {
      following = true;
      apply(Playback.next(playback, steps.length));
    },
    overview: () => {
      following = false;
      apply(Playback.overview());
    },
  };
  for (const [action, run] of Object.entries(actions)) {
    control(action).addEventListener("click", () => {
      if (control(action).getAttribute("aria-disabled") !== "true") run();
    });
  }
  const release = () => {
    following = false;
  };
  for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) {
    window.addEventListener(type, release, { capture: true, passive: true });
  }
  controls.hidden = false;
  figure.classList.add("is-enhanced");
  label();
};
