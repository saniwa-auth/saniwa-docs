const still = window.matchMedia("(prefers-reduced-motion: reduce)");

export const prefersStill = () => still.matches;

export const toButton = (element) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = element.className;
  Object.assign(button.dataset, element.dataset);
  button.append(...element.childNodes);
  element.replaceWith(button);
  return button;
};

export const boxIn = (container, element) => {
  const outer = container.getBoundingClientRect();
  const { left, top, width, height } = element.getBoundingClientRect();
  const x = left - outer.left;
  const y = top - outer.top;
  return { left: x, top: y, right: x + width, bottom: y + height, cx: x + width / 2, cy: y + height / 2 };
};

export const clearDots = (container) => {
  for (const dot of container.querySelectorAll(".dot")) {
    for (const animation of dot.getAnimations()) animation.cancel();
    dot.remove();
  }
};

export const clearFlow = (figure) => {
  for (const dot of figure.querySelectorAll(".c-dot")) dot.remove();
};

// 途中で取り消されたら false を返す
export const follow = (path, duration) => new Promise((resolve) => {
  const svg = path.ownerSVGElement;
  if (still.matches || svg.getBoundingClientRect().width === 0) return resolve(true);
  const dot = document.createElementNS(path.namespaceURI, "circle");
  dot.setAttribute("class", "c-dot");
  dot.setAttribute("r", "5");
  const length = path.getTotalLength();
  const place = (p) => {
    const { x, y } = path.getPointAtLength(length * p);
    dot.setAttribute("cx", x);
    dot.setAttribute("cy", y);
  };
  place(0);
  svg.append(dot);
  const start = performance.now();
  const step = (now) => {
    if (!dot.isConnected) return resolve(false);
    const p = Math.min(Math.max((now - start) / duration, 0), 1);
    place(p);
    if (p < 1) return requestAnimationFrame(step);
    dot.remove();
    resolve(true);
  };
  requestAnimationFrame(step);
});

// 途中で取り消されたら false を返す
export const travel = (container, points, duration) => {
  if (still.matches) return Promise.resolve(true);
  const lengths = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]));
  const total = lengths.reduce((sum, length) => sum + length, 0) || 1;
  let walked = 0;
  const frames = points.map(([x, y], i) => {
    walked += i === 0 ? 0 : lengths[i - 1];
    return { transform: `translate(${x}px, ${y}px)`, offset: Math.min(walked / total, 1) };
  });
  frames[frames.length - 1].offset = 1;
  const dot = document.createElement("span");
  dot.className = "dot";
  dot.setAttribute("aria-hidden", "true");
  container.append(dot);
  return dot.animate(frames, { duration, easing: "ease-in-out", fill: "both" }).finished.then(
    () => {
      dot.remove();
      return true;
    },
    () => false,
  );
};
