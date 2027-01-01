import { describe, expect, it, vi } from "vitest";
import { addDownloads, standalone } from "../js/diagram-downloads";

function diagram(id: string, source: string) {
  const el = document.createElement("pre");
  el.id = id;
  el.dataset.graph = source;
  el.innerHTML = '<svg viewBox="0 0 500 60"><g><text>λ &amp; 上海</text></g></svg>';
  return el;
}

describe("diagram downloads", () => {
  it("keeps separate sources and an untouched drawing after zoom", async () => {
    const blobs: Blob[] = [];
    const names: string[] = [];
    const create = vi.spyOn(URL, "createObjectURL").mockImplementation((b) => {
      blobs.push(b as Blob);
      return "blob:sample";
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    try {
      const left = diagram("one", "graph TD; A-->B");
      const right = diagram("two", "digraph { A -> B }");
      const svg = left.querySelector("svg")!;
      addDownloads(left, svg, "mmd");
      addDownloads(right, right.querySelector("svg"), "dot");
      svg.setAttribute("transform", "scale(4)");
      left.querySelector("button")!.click();
      right.querySelectorAll("button")[1].click();
      const image = await blobs[0].text();
      expect(image).not.toContain("scale(4)");
      expect(image).toContain("λ &amp; 上海");
      expect(await blobs[1].text()).toBe(right.dataset.graph);
      expect(names).toEqual(["one.svg", "two.dot"]);
      left.dataset.graph = "graph TD; A-->C";
      addDownloads(left, svg, "mmd");
      expect(left.querySelectorAll("button")).toHaveLength(2);
      left.querySelectorAll("button")[1].click();
      expect(await blobs[2].text()).toBe(left.dataset.graph);
    } finally {
      create.mockRestore();
      click.mockRestore();
    }
  });

  it("pairs the source and drawing by tab when LiveView reuses the same graph", () => {
    const el = diagram("content-view-mermaid", "graph TD; A-->B");
    el.dataset.downloadName = "architecture";
    const names: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:sample");
    try {
      addDownloads(el, el.querySelector("svg")!, "mmd");
      el.querySelectorAll("button").forEach((b) => b.click());
      el.dataset.downloadName = "orders/overview";
      el.querySelectorAll("button").forEach((b) => b.click());
      expect(names).toEqual(["architecture.svg", "architecture.mmd", "orders-overview.svg", "orders-overview.mmd"]);
    } finally {
      create.mockRestore();
      click.mockRestore();
    }
  });

  it("keeps labels and internal markers without active content or external references", () => {
    const svg = diagram("unsafe", "").querySelector("svg")!;
    svg.innerHTML = '<a href="https://example.org"><text onclick="run()">Hello</text></a>' +
      '<image href="https://example.org"/>' +
      '<path marker-end="url(#tip)"></path>';
    svg.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "style")).textContent = '@import "https://example.org";';
    svg.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "script")).textContent = "run()";
    const css = "@keyframes dash{to{stroke-dashoffset:0}} .node{fill:red}";
    svg.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "style")).textContent = css;
    const image = standalone(svg);
    expect(image).toContain(css);
    expect(image).not.toMatch(/example.org|run\(|<script|onclick/);
    expect(image).toContain("Hello");
    expect(image).toContain("url(#tip)");
    expect(svg.querySelector("a")).toBeTruthy();
  });
});
