import { setUpConcept } from "./concept.js";
import { setUpPluginCheck } from "./plugin-check.js";
import { setUpSequence } from "./sequence.js";
import { setUpWorld } from "./world.js";

const controlledBy = (button) => document.getElementById(button.getAttribute("aria-controls"));

const setUpTabs = (root) => {
  const list = root.querySelector(".tablist");
  const tabs = [...list.querySelectorAll("button")];
  const select = (selected) => {
    for (const tab of tabs) {
      tab.setAttribute("aria-selected", String(tab === selected));
      tab.tabIndex = tab === selected ? 0 : -1;
      controlledBy(tab).hidden = tab !== selected;
    }
  };
  list.setAttribute("role", "tablist");
  list.hidden = false;
  for (const tab of tabs) {
    tab.setAttribute("role", "tab");
    const panel = controlledBy(tab);
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tab.id);
    panel.querySelector("h4").hidden = true;
    tab.addEventListener("click", () => select(tab));
  }
  list.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const current = tabs.indexOf(event.target);
    const next = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const tab = tabs[(next + tabs.length) % tabs.length];
    select(tab);
    tab.focus();
  });
  select(tabs[0]);
};

const setUpContents = () => {
  const details = document.querySelector(".toc details");
  const wide = window.matchMedia("(min-width: 1080px)");
  const fold = () => {
    details.open = wide.matches;
  };
  wide.addEventListener("change", fold);
  fold();

  const links = [...details.querySelectorAll("a")];
  for (const link of links) {
    link.addEventListener("click", () => {
      if (!wide.matches) details.open = false;
    });
  }

  const sections = links.map((link) => document.getElementById(link.hash.slice(1)));
  const visible = new Set();
  const mark = (section) => {
    links.forEach((link, i) => {
      if (sections[i] === section) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  };
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      const first = sections.find((section) => visible.has(section));
      if (first !== undefined) mark(first);
      else if (sections[0].getBoundingClientRect().top > 0) mark(undefined);
    },
    { rootMargin: "-16px 0px -70% 0px" },
  );
  for (const section of sections) observer.observe(section);
};

setUpContents();
for (const root of document.querySelectorAll("[data-tabs]")) setUpTabs(root);
for (const figure of document.querySelectorAll(".sequence")) setUpSequence(figure);
for (const figure of document.querySelectorAll(".concept")) setUpConcept(figure);
for (const figure of document.querySelectorAll(".plugin-check")) setUpPluginCheck(figure);
for (const figure of document.querySelectorAll(".world")) setUpWorld(figure);
