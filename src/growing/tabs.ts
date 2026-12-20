// Growing | Notes on the homepage (spec 022). This stub only wires the two tabs. Growing is
// first and open by default (/#notes opens Notes); an inline script in the page already chose
// Growing before the first paint, by CSS alone. Where the 3D garden can't run (it falls back to its poster),
// Notes opens instead: the notes list is the page's list view. The Growing tab's own code (growing-tab.ts) is fetched by
// import() once the page has loaded, the garden is up and the browser is idle, or at once when
// Growing is clicked, so the garden's fast start keeps the machine to itself.
// Arrow keys move between the tabs, and the address follows (#notes), so either can be linked.
const list = document.querySelector<HTMLElement>(".notes-tabs");
const tabs = [...(list?.querySelectorAll<HTMLElement>("[role=tab]") ?? [])];
const panels = tabs.map((t) => document.getElementById(t.getAttribute("aria-controls") ?? ""));
if (list && panels[1]) {
  const w = window as any;
  const open = () => tabs[0].getAttribute("aria-selected") === "true";
  // The garden game wants nothing new on screen while it plays (E155): the tab isn't built or
  // polled in play, and catches up when play stops.
  let inPlay = false, started = false, waiting = false;
  const load = () =>
    (w.__growing ??= import("./growing-tab.ts")).then((m: any) => {
      if (inPlay && !started) return void (waiting = true);
      started = true;
      m.growing(panels[0], tabs[0], open() && !inPlay);
    });
  addEventListener("garden:play", () => ((inPlay = true), started && load()));
  addEventListener("garden:stopped", () => ((inPlay = false), (started || waiting) && open() && load()));
  let touched = false;
  const fallback = () => document.getElementById("garden")?.dataset.state === "fallback";
  const show = (i: number, focus = false, now = true, hash = true) => {
    tabs.forEach((t, k) => {
      t.setAttribute("aria-selected", String(k === i));
      t.tabIndex = k === i ? 0 : -1;
      panels[k]!.hidden = k !== i;
    });
    if (focus) tabs[i].focus();
    if (hash && (location.hash === "#notes") !== (i === 1)) history.replaceState(null, "", i ? "#notes" : location.pathname + location.search);
    if (now && (!i || w.__growing)) load();
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => ((touched = true), show(i)));
    t.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      touched = true;
      e.preventDefault();
      show((i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length, true); // room for more tabs
    });
  });
  addEventListener("hashchange", () => show(location.hash === "#notes" ? 1 : 0));
  const asked = location.hash === "#notes" ? 1 : location.hash === "#growing" ? 0 : null;
  show(asked ?? (fallback() ? 1 : 0), false, false, asked !== null);
  list.hidden = false;
  list.parentElement!.classList.add("tabbed");
  list.closest("section")?.classList.add("tabs-on"); // the stub's attributes rule from here
  // After load, once the garden has left "loading" (live, or its poster; at most 10 s), when the
  // browser is idle: the Growing tab's code, if Growing is still open.
  const idle = () => (w.requestIdleCallback ? w.requestIdleCallback(() => open() && load(), { timeout: 3000 }) : setTimeout(() => open() && load(), 200));
  const garden = document.getElementById("garden");
  const afterGarden = () => {
    if (!garden || garden.dataset.state !== "loading") return idle();
    const obs = new MutationObserver(() => garden.dataset.state !== "loading" && go());
    const cap = setTimeout(() => go(), 10000);
    const go = () => {
      obs.disconnect();
      clearTimeout(cap);
      // The garden fell back to its poster: the notes list, unless a tab was chosen.
      if (fallback() && asked === null && !touched) show(1, false, false, false);
      idle();
    };
    obs.observe(garden, { attributes: true, attributeFilter: ["data-state"] });
  };
  if (document.readyState === "complete") afterGarden();
  else addEventListener("load", afterGarden, { once: true });
}

export {};
