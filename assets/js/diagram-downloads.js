// Save the diagram the renderer produced, before svg-pan-zoom adds its viewport.
// A downloaded SVG opens in its own browser context. Keep the drawing and
// Mermaid's XHTML labels, but drop navigation, scripting and remote resources.
export function standalone(svg) {
  const copy = svg.cloneNode(true);
  const allowed = new Set(
    ("svg g path defs rect line polygon polyline ellipse circle title desc text tspan " +
     "marker lineargradient radialgradient stop pattern mask clippath style use symbol " +
     "foreignobject div span p b strong i em code br sub sup").split(" ")
  );
  const external = /@(?!keyframes\s)|\\|\/\*|image(?:-set)?\s*\(|url\s*\(\s*(?!#)/i;
  // Mermaid includes @keyframes even for static flowcharts. Keep the
  // stylesheet with the diagram colours, but reject imports and remote URLs.
  for (const el of [copy, ...copy.querySelectorAll("*")]) {
    const tag = el.localName.toLowerCase();
    if (tag === "a") {
      el.replaceWith(...el.childNodes);
      continue;
    }
    if (!allowed.has(tag) || (tag === "style" && external.test(el.textContent))) {
      el.remove();
      continue;
    }
    for (const attr of [...el.attributes]) {
      const name = attr.localName.toLowerCase();
      if (name.startsWith("on") || name === "base" || name === "src" ||
          (name === "href" && !attr.value.startsWith("#")) ||
          external.test(attr.value)) {
        el.removeAttributeNode(attr);
      }
    }
  }
  return new XMLSerializer().serializeToString(copy);
}

function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function addDownloads(el, svg, extension) {
  const source = el.dataset.graph;
  const drawing = standalone(svg);
  const tools = document.createElement("div");
  tools.className = "diagram-downloads";
  for (const [label, suffix, text, type] of [
    ["SVG", "svg", drawing, "image/svg+xml;charset=utf-8"],
    ["Source", extension, source, "text/plain;charset=utf-8"],
  ]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-label", `Download diagram ${label}`);
    button.dataset.tooltipText = `Download .${suffix}`;
    button.addEventListener("click", () => {
      // LiveView reuses the same element for different tabs, even for identical graphs.
      const id = el.dataset.downloadName || el.id;
      const name = id.replace(/[^a-z0-9_-]+/gi, "-").slice(0, 160) || "diagram";
      download(`${name}.${suffix}`, text, type);
    });
    tools.append(button);
  }
  el.querySelector(":scope > .diagram-downloads")?.remove();
  el.append(tools);
}
