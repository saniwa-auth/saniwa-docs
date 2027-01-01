import { clearFlow, follow } from "./ui.js";

// 値は、生成コードの exchangeAction が返す状態とエラー
const views = {
  unused: { stamp: "未使用", tone: "", current: ["Issued", "なし"], next: ["Used", "Active"], error: "" },
  used: { stamp: "使用済み", tone: "bad", current: ["Used", "Active"], next: ["Used", "Revoked"], error: "CodeReplayed" },
  other: { stamp: "別のクライアント", tone: "bad", current: ["Issued", "なし"], next: ["Issued", "なし"], error: "InvalidGrant" },
};

export const setUpFunctionFigure = (figure) => {
  const choices = figure.querySelector(".segmented");
  const buttons = [...choices.querySelectorAll("[data-case]")];
  const results = [...figure.querySelectorAll("[data-result]")];
  const drawings = [...figure.querySelectorAll("svg.art")];
  const live = figure.querySelector("[data-live]");
  let selected = "unused";
  let turn = 0;

  const all = (selector) => [...figure.querySelectorAll(selector)];
  const write = (slot, value, changed) => {
    for (const tag of all(`[data-slot="${slot}"]`)) {
      tag.querySelector("text").textContent = value;
      tag.dataset.tone = value === "なし" ? "none" : value;
      tag.classList.toggle("is-changed", changed);
    }
  };

  const draw = (key, returned) => {
    const view = views[key];
    ["code", "token"].forEach((name, i) => {
      write(`current-${name}`, view.current[i], false);
      write(`next-${name}`, view.next[i], view.next[i] !== view.current[i]);
    });
    for (const stamp of all(".f-stamp")) {
      stamp.dataset.tone = view.tone;
      stamp.querySelector("text").textContent = view.stamp;
    }
    for (const error of all(".f-error")) error.textContent = view.error;
    for (const exit of all("[data-exit]")) exit.classList.toggle("is-closed", !returned.includes(exit.dataset.exit));
  };

  const select = async (key, animate) => {
    const current = ++turn;
    selected = key;
    const result = results.find((item) => item.dataset.result === key);
    const returned = result.dataset.returns.split(" ");
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.case === key));
    for (const item of results) item.classList.toggle("is-shown", item === result);
    clearFlow(figure);
    figure.classList.toggle("is-flowing", animate);
    draw(key, returned);
    if (!animate) return;
    live.textContent = [...result.childNodes]
      .filter((node) => !(node instanceof Element && node.classList.contains("case")))
      .map((node) => node.textContent)
      .join("")
      .trim();
    const run = (selector) => Promise.all(drawings.flatMap((drawing) => [...drawing.querySelectorAll(selector)]).map((path) => follow(path, 350)));
    await run("[data-in]");
    if (current !== turn) return;
    await run(returned.map((name) => `[data-out-route="${name}"]`).join(", "));
    if (current === turn) figure.classList.remove("is-flowing");
  };

  for (const button of buttons) button.addEventListener("click", () => select(button.dataset.case, true));
  for (const ticket of all(".f-input")) {
    ticket.addEventListener("click", () => {
      const keys = Object.keys(views);
      select(keys[(keys.indexOf(selected) + 1) % keys.length], true);
    });
  }
  choices.hidden = false;
  figure.classList.add("is-enhanced");
  select("unused", false);
};
