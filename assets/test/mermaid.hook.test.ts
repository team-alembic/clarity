import { beforeEach, describe, expect, it, vi } from "vitest";

// Mermaid and svg-pan-zoom need real layout, so stand in for both.
const { svgPanZoom } = vi.hoisted(() => ({
  svgPanZoom: vi.fn(() => ({ resize: vi.fn() })),
}));

vi.mock("svg-pan-zoom", () => ({ default: svgPanZoom }));
vi.mock("mermaid", () => ({
  default: {
    initialize: vi.fn(),
    render: vi.fn(async () => ({ svg: '<svg viewBox="0 0 10 10"></svg>' })),
  },
}));

import Mermaid from "../js/mermaid.hook.js";

// A hook on a <pre> holding a diagram, with the given data attributes.
function hookFor(id: string, data: Record<string, string> = {}) {
  const el = document.createElement("pre");
  el.id = id;
  Object.assign(el.dataset, { graph: "stateDiagram-v2\n  [*] --> a" }, data);
  return Object.assign(Object.create(Mermaid), { el });
}

beforeEach(() => svgPanZoom.mockClear());

describe("render", () => {
  it("lets the user pan and zoom a diagram", async () => {
    const hook = hookFor("pannable");

    await hook.render();

    expect(svgPanZoom).toHaveBeenCalledOnce();
    expect(hook.el.querySelector("svg").getAttribute("preserveAspectRatio")).toBe("xMidYMid slice");
  });

  it("fits a diagram that opts out of pan and zoom to its box", async () => {
    const hook = hookFor("fitted", { panZoom: "false" });

    await hook.render();

    expect(svgPanZoom).not.toHaveBeenCalled();
    expect(hook.el.querySelector("svg").getAttribute("preserveAspectRatio")).toBe("xMidYMid meet");
  });
});

it("restores the picture and its downloads after a failed tab change", async () => {
  const hook = hookFor("failed-update");
  await hook.render();
  const original = hook.el.dataset.graph;
  const mermaid = (await import("mermaid")).default;
  vi.mocked(mermaid.render).mockImplementationOnce(async () => {
    // Mermaid can remove the previous SVG before discovering a parse error.
    hook.el.querySelector(":scope > svg")?.remove();
    throw new Error("parse error");
  });
  hook.el.dataset.graph = "unrenderable";
  await expect(hook.render()).rejects.toThrow("parse error");
  expect(hook.el.querySelector(".diagram-downloads")).toBeNull();
  expect(hook.el.querySelector('[role="alert"]')).toBeTruthy();

  hook.el.dataset.graph = original;
  await hook.render();
  expect(hook.el.querySelector('[role="alert"]')).toBeNull();
  expect(hook.el.querySelector(":scope > svg")).toBeTruthy();
  expect(hook.el.querySelectorAll(".diagram-downloads button")).toHaveLength(2);
});

it("keeps a cached diagram when the tab just left finishes rendering late", async () => {
  const hook = hookFor("quick-switch");
  const mermaid = (await import("mermaid")).default;
  const render = vi.mocked(mermaid.render);
  await hook.render();
  const original = hook.el.dataset.graph;
  const id = render.mock.lastCall![0];
  let finish!: () => void;
  const next = new Promise<void>((resolve) => { finish = resolve; });
  render.mockImplementationOnce(async (renderId) => {
    await next;
    if (renderId === id) hook.el.querySelector(":scope > svg")?.remove();
    return { svg: "<svg>stale</svg>", diagramType: "flowchart" };
  });
  hook.el.dataset.graph = "flowchart TD; A-->B";
  const pending = hook.render();
  await vi.waitFor(() => expect(render.mock.lastCall![1]).toBe(hook.el.dataset.graph));
  hook.el.dataset.graph = original;
  await hook.render();
  finish();
  await pending;
  expect(hook.el.querySelector(":scope > svg")).toBeTruthy();
  expect(hook.el.textContent).not.toContain("stale");
  expect(hook.el.querySelector(".diagram-downloads").hidden).toBe(false);
});
