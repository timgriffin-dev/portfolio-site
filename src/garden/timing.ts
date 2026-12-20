// The `?timing` panel (spec 007, issue #21): shows how long each garden load phase took, so you can
// measure on an iPhone, which has no dev tools. Loaded only with `?timing` in the URL, once the
// garden is ready or has fallen back. Reads the `garden: …` performance marks and measures the page
// already makes; sends nothing anywhere.

export type Info = { gpu: string; parallel?: boolean; reason?: string };

const BUILD = ["renderer", "land", "stones, roots, bushes", "grass", "flowers", "plants", "night", "clouds", "shaders", "first frame"];

// When the poster was shown: its largest-contentful-paint if the browser reports one, else when
// its file finished arriving.
async function posterTime(el: HTMLElement): Promise<number | undefined> {
  const img = el.querySelector<HTMLImageElement>(".garden-poster img");
  if (!img) return undefined;
  try {
    const lcp = await new Promise<number | undefined>((resolve) => {
      new PerformanceObserver((list, obs) => {
        obs.disconnect();
        const e = list.getEntries().filter((x: any) => x.element === img).pop() as any;
        resolve(e ? e.renderTime || e.loadTime || e.startTime : undefined);
      }).observe({ type: "largest-contentful-paint", buffered: true });
      setTimeout(() => resolve(undefined), 100);
    });
    if (lcp) return lcp;
  } catch {}
  const src = img.currentSrc || img.src;
  const r = performance.getEntriesByType("resource").find((x) => x.name === src) as PerformanceResourceTiming | undefined;
  return r ? r.responseEnd : undefined;
}

// Whether the 3D code came over the network or from the cache, from the script files fetched
// after the page was parsed (the garden's dynamic imports).
function source(after: number | undefined): string {
  const scripts = (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).filter(
    (r) => r.initiatorType === "script" || r.initiatorType === "other" || /\.js(\?|$)/.test(r.name),
  ).filter((r) => /\.js(\?|$)/.test(r.name) && (after === undefined || r.startTime >= after - 1));
  if (!scripts.length) return "3D code: not loaded";
  const bytes = scripts.reduce((s, r) => s + (r.transferSize || 0), 0);
  return bytes > 0 ? `3D code: network (${Math.round(bytes / 1024)} KB)` : "3D code: cache";
}

export async function show(el: HTMLElement, info: Info) {
  const at = new Map<string, number>();
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (nav) at.set("page", nav.domInteractive);
  const poster = await posterTime(el);
  if (poster !== undefined) at.set("poster", poster);
  let shaders: number | undefined;
  for (const m of performance.getEntriesByType("mark")) {
    if (m.name === "garden: shader count") shaders = (m as PerformanceMark).detail;
    else if (m.name.startsWith("garden: ")) at.set(m.name.slice(8), m.startTime);
  }
  for (const m of performance.getEntriesByType("measure")) if (m.name.startsWith("garden: ")) at.set(m.name.slice(8), m.startTime + m.duration);

  const order = ["page", "poster", "download", "idle", "on screen", "code", ...BUILD, "fade start", "ready"];
  document.getElementById("garden-timing")?.remove(); // a stuck panel, now replaced
  const panel = document.createElement("aside");
  panel.id = "garden-timing";
  panel.setAttribute("aria-label", "Garden load timings");
  const css = panel.style;
  Object.assign(css, {
    position: "fixed", left: "8px", right: "8px", bottom: "8px", zIndex: "50", margin: "0 auto",
    maxWidth: "26rem", maxHeight: "calc(100vh - 16px)", overflow: "auto", boxSizing: "border-box",
    padding: "8px 10px", borderRadius: "10px", background: "rgb(0 0 0 / 0.82)", color: "#fff",
    font: "12px/1.35 ui-monospace, Menlo, monospace",
  } as Partial<CSSStyleDeclaration>);

  const head = document.createElement("div");
  // Still loading: the first step that hasn't happened yet is what it's waiting for.
  const waiting = order.slice(2).find((p) => !at.has(p));
  const state =
    el.dataset.state === "fallback" ? `fallback: poster only (${info.reason ?? "unknown reason"})`
    : el.dataset.state === "loading" ? `stuck: loading, waiting for: ${waiting ?? "ready"}`
    : "live";
  head.textContent = `garden ${state}`;
  head.style.fontWeight = "700";
  panel.append(head);

  const grid = document.createElement("div");
  Object.assign(grid.style, { display: "grid", gridTemplateColumns: "repeat(2, 1fr)", columnGap: "14px" });
  for (const phase of order) {
    const ms = at.get(phase);
    if (ms === undefined) continue;
    const row = document.createElement("div");
    row.dataset.phase = phase;
    row.dataset.ms = String(Math.round(ms));
    Object.assign(row.style, { display: "flex", justifyContent: "space-between", gap: "6px" });
    const name = document.createElement("span");
    name.textContent = phase;
    const val = document.createElement("span");
    val.textContent = `${Math.round(ms)}`;
    row.append(name, val);
    grid.append(row);
  }
  panel.append(grid);

  const meta = document.createElement("div");
  meta.style.marginTop = "4px";
  meta.style.opacity = "0.85";
  meta.style.overflowWrap = "anywhere";
  meta.textContent = [
    "ms since page start",
    `${innerWidth}×${innerHeight} @ dpr ${devicePixelRatio}`,
    nav ? `page: ${nav.transferSize > 0 ? "network" : "cache"}` : "",
    source(at.get("page")),
    `GPU: ${info.gpu || "unknown"}`,
    info.parallel === undefined ? "" : `parallel compile: ${info.parallel ? "yes" : "no"}`,
    shaders === undefined ? "" : `shaders before first frame: ${shaders}`,
    at.has("shaders capped") ? "shaders: capped" : "",
    at.has("context lost") ? `WebGL context lost while loading${el.dataset.state === "ready" ? ", built again" : ""}` : "",
    `motion: ${matchMedia("(prefers-reduced-motion: reduce)").matches ? "reduced" : "full"}`,
    el.dataset.loop ? `loop: ${el.dataset.loop}` : "",
  ].filter(Boolean).join(" · ");
  panel.append(meta);
  document.body.append(panel);
}
