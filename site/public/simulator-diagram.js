import { prefersStill } from "./ui.js";

const width = 168;
const nodeWidth = 112;
const sizes = { regular: { nodeHeight: 38, gap: 26, idY: 16, jaY: 30 }, compact: { nodeHeight: 29, gap: 12, idY: 12, jaY: 24 } };

const create = (name, attributes, parent) => {
  const element = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  parent.append(element);
  return element;
};

const write = (parent, y, content, className) => {
  create("text", { x: width / 2, y, class: className }, parent).textContent = content;
};

export const createMachine = (host, { key, title, states, bad }, edges, compact) => {
  const { nodeHeight, gap, idY, jaY } = compact ? sizes.compact : sizes.regular;
  host.querySelector("svg")?.remove();
  const height = states.length * nodeHeight + (states.length - 1) * gap + 4;
  const svg = create("svg", { viewBox: `0 0 ${width} ${height}`, role: "img" }, host);
  const defs = create("defs", {}, svg);
  const marker = (suffix, className) => {
    const element = create("marker", { id: `head-${key}${suffix}`, viewBox: "0 0 8 8", refX: 7.5, refY: 4, markerWidth: 8, markerHeight: 8, markerUnits: "userSpaceOnUse", orient: "auto" }, defs);
    create("path", { d: "M0 0L8 4L0 8z", class: `edge-head ${className}` }, element);
    return `url(#head-${key}${suffix})`;
  };
  const heads = { idle: marker("", ""), taken: marker("-taken", "is-taken") };
  const top = (index) => 2 + index * (nodeHeight + gap);
  const center = width / 2;

  const route = (from, to) => {
    const i = states.findIndex(([id]) => id === from);
    const j = states.findIndex(([id]) => id === to);
    const down = j > i;
    if (Math.abs(j - i) === 1) {
      const x = edges.has(`${to}>${from}`) ? center + (down ? 14 : -14) : center;
      return `M${x} ${top(i) + (down ? nodeHeight : 0)}L${x} ${top(j) + (down ? 0 : nodeHeight)}`;
    }
    const side = down ? 1 : -1;
    const x = center + side * (nodeWidth / 2);
    const bend = x + side * Math.min(26, 12 + 5 * Math.abs(j - i)) * 1.33;
    const start = top(i) + nodeHeight / 2 + side * 7;
    const end = top(j) + nodeHeight / 2 - side * 7;
    return `M${x} ${start}C${bend} ${start} ${bend} ${end} ${x} ${end}`;
  };

  const paths = new Map([...edges].map((edge) => [edge, create("path", { d: route(...edge.split(">")), class: "edge", "marker-end": heads.idle }, svg)]));
  const nodes = new Map(states.map(([id, ja], i) => {
    const node = create("g", { class: bad.includes(id) ? "state is-bad" : "state" }, svg);
    create("rect", { x: center - nodeWidth / 2, y: top(i), width: nodeWidth, height: nodeHeight, rx: 8 }, node);
    if (id === "None") write(node, top(i) + nodeHeight / 2 + 4, ja, "state-ja");
    else {
      write(node, top(i) + idY, id, "state-id");
      write(node, top(i) + jaY, ja, "state-ja");
    }
    return [id, node];
  }));
  const dot = create("circle", { r: 5, class: "sim-dot", visibility: "hidden" }, svg);

  const mark = (edge) => {
    for (const [name, path] of paths) {
      path.classList.toggle("is-taken", name === edge);
      path.setAttribute("marker-end", name === edge ? heads.taken : heads.idle);
    }
  };

  return {
    show: (value, expired) => {
      for (const [id, node] of nodes) {
        node.classList.toggle("is-current", id === value);
        node.classList.toggle("is-expired", id === value && expired);
      }
      host.classList.toggle("is-expired", expired);
      const ja = states.find(([id]) => id === value)[1];
      svg.setAttribute("aria-label", `${title}: ${value === "None" ? ja : `${value} ${ja}`}${expired ? " 有効期限切れ" : ""}`);
    },
    rest: () => {
      mark(null);
      for (const animation of dot.getAnimations()) animation.cancel();
      dot.setAttribute("visibility", "hidden");
    },
    take: (from, to) => {
      const edge = `${from}>${to}`;
      const path = paths.get(edge);
      if (path === undefined) return Promise.resolve(true);
      mark(edge);
      if (prefersStill()) return Promise.resolve(true);
      const length = path.getTotalLength();
      const frames = Array.from({ length: 21 }, (_, i) => {
        const { x, y } = path.getPointAtLength((length * i) / 20);
        return { transform: `translate(${x}px, ${y}px)` };
      });
      dot.setAttribute("visibility", "visible");
      return dot.animate(frames, { duration: 550, easing: "ease-in-out" }).finished.then(
        () => {
          dot.setAttribute("visibility", "hidden");
          return true;
        },
        () => false,
      );
    },
  };
};
