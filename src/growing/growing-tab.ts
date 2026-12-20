// The Growing tab (spec 022): this repo's check results, as GitHub has them, one line per check.
// Loaded only when the tab is first opened (import() from the homepage's stub).
//
// - It fetches /api/growing and nothing else, and only while the tab is open and the page is
//   visible: every `poll` seconds from the reply, twice as long each time nothing has changed
//   (up to 8 times), one request at a time.
// - Everything from a reply goes on the page as text (textContent). There is no HTML sink here,
//   and a link is made only for an address on github.com; anything else stays plain text.
// - New rows are appended; rows already shown are never redrawn (one the reply drops is removed).

type Json = Record<string, any>;

const GITHUB = "https://github.com/";
const README = "#check-it-yourself";
const POLL = 60; // seconds, when a reply names none
const MARK: Record<string, string> = { pass: "✓", fail: "✗", skip: "–" };
const SAID: Record<string, string> = { pass: "passed", fail: "failed", stopped: "stopped" };

function el(tag: string, cls = "", text?: string): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
/** A link, but only to github.com. Any other address gives plain text. */
function link(text: string, href: unknown, cls = ""): HTMLElement {
  if (typeof href !== "string" || !href.startsWith(GITHUB)) return el("span", cls, text);
  const a = el("a", cls, text) as HTMLAnchorElement;
  a.href = href;
  return a;
}
const dot = () => {
  const d = el("span", "growing-dot");
  d.setAttribute("aria-hidden", "true");
  d.hidden = true;
  return d;
};
function ago(iso: unknown): string {
  const s = (Date.now() - Date.parse(String(iso))) / 1000;
  if (Number.isNaN(s)) return "";
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return `${d} ${d === 1 ? "day" : "days"} ago`;
}
const place = (x: Json) => (x.where === "main" ? "main" : Number.isInteger(x.pr) ? `Pull request #${x.pr}` : "A branch");
const short = (sha: unknown) => String(sha ?? "").slice(0, 7);
/** Replaces an element's children with these parts, a middle dot between them. */
function say(into: HTMLElement, parts: (HTMLElement | string | null | false)[]) {
  const kept = parts.filter((p): p is HTMLElement | string => !!p);
  into.replaceChildren(...kept.flatMap((p, i) => (i ? [" · ", p] : [p])));
}

let built: { set(open: boolean): void } | null = null;

/** Called by the homepage's stub each time the tabs change. Builds the panel the first time. */
export function growing(panel: HTMLElement, tab: HTMLElement, open: boolean) {
  (built ??= build(panel, tab)).set(open);
}

function build(panel: HTMLElement, tab: HTMLElement) {
  const tabDot = dot(), topDot = dot();
  tab.append(tabDot);
  // One plain line on what the tab is; N is the shown run's own count of checks.
  const intro = el("p", "growing-intro");
  intro.hidden = true;
  const status = el("p", "growing-status");
  const summary = el("span");
  summary.setAttribute("aria-live", "polite");
  status.append(topDot, summary);
  const note = el("p", "growing-note", "Can't reach GitHub right now.");
  note.hidden = true;
  const rows = el("ol", "growing-rows");
  const past = el("ul", "growing-past");
  const pastTitle = el("h3", "growing-sub", "Earlier runs");
  pastTitle.hidden = true;
  const how = el("p", "growing-how");
  how.append("Each line is a real check, run on the commit shown. ", link("Check it yourself", GITHUB + "timgriffin-dev/portfolio-site" + README), ".");
  panel.append(intro, status, note, rows, pastTitle, past, how);

  let shown = ""; // which run the rows belong to
  const drawn = new Map<string, string>(); // check id -> what its row says
  let pastDrawn = "";

  function row(run: Json, line: Json): HTMLElement {
    const li = el("li");
    const result = String(line.result);
    li.dataset.check = String(line.id);
    li.dataset.result = result;
    const mark = el("span", "", MARK[result] ?? "?");
    mark.dataset.mark = "";
    const what = el("span", "growing-what", String(line.name));
    if (line.measure) what.append(" · ", el("span", "growing-measure", String(line.measure)));
    li.append(el("span", "growing-id", String(line.id)), " ", mark, " ", what);
    if (line.source === "github" || line.source === "local") {
      li.dataset.source = line.source;
      // A GitHub row links its public log; a local row links the commit it ran on.
      const where = line.source === "github" ? link("ran on GitHub", line.logUrl) : link("ran locally", run.commitUrl);
      const tail = el("span", "growing-where");
      tail.append(el("span", "growing-sep", "· "), where);
      li.append(" ", tail);
    }
    return li;
  }

  function draw(reply: Json | null) {
    const ok = !!reply && reply.v === 1 && reply.state !== "unavailable" && !reply.stale;
    const run: Json | null = reply && reply.run && typeof reply.run === "object" ? reply.run : null;
    const running = ok && reply!.state === "running";
    tabDot.hidden = topDot.hidden = !running;
    note.hidden = ok;
    const total = run && Number.isInteger(run.total) && run.total > 0 ? run.total : 0;
    if (total) intro.textContent = `This site is built with AI agents and checked by ${total} tests on every change. Watch them run.`;
    intro.hidden = !total;
    if (run) {
      const lines: Json[] = Array.isArray(run.lines) ? run.lines : [];
      const key = `${run.where} ${run.pr} ${run.sha}`;
      if (key !== shown) {
        shown = key;
        drawn.clear();
        rows.replaceChildren();
      }
      for (const line of lines) {
        if (!line || typeof line !== "object") continue;
        const id = String(line.id), text = JSON.stringify(line);
        if (drawn.get(id) === text) continue;
        const old = drawn.has(id) && [...rows.children].find((r) => (r as HTMLElement).dataset.check === id);
        if (old) old.replaceWith(row(run, line));
        else rows.append(row(run, line));
        drawn.set(id, text);
      }
      // A row the reply no longer has (GitHub's record changed) goes; the others stay as they are.
      const now = new Set(lines.map((l) => String(l?.id)));
      for (const r of [...rows.children] as HTMLElement[])
        if (!now.has(r.dataset.check ?? "")) {
          drawn.delete(r.dataset.check ?? "");
          r.remove();
        }
      const hidden = Number(run.hidden) || 0;
      const done = lines.length + hidden;
      say(summary, [
        link(place(run), run.url),
        link(short(run.sha), run.commitUrl ?? (run.where === "main" ? run.url : null), "growing-sha"),
        run.status === "running" ? `${done} of ${Number(run.total) || done} checks done` : (SAID[run.conclusion] ?? "finished"),
        run.status !== "running" && `ran ${ago(run.completedAt ?? run.startedAt)}`,
        hidden > 0 && `${hidden} ${hidden === 1 ? "line" : "lines"} hidden`,
      ]);
    } else if (ok) {
      shown = "";
      drawn.clear();
      rows.replaceChildren();
      say(summary, ["No check runs yet."]);
    }
    if (ok && Array.isArray(reply!.history)) {
      const list: Json[] = reply!.history.filter((h: unknown) => h && typeof h === "object");
      const text = JSON.stringify(list);
      if (text !== pastDrawn) {
        pastDrawn = text;
        pastTitle.hidden = !list.length;
        past.replaceChildren(
          ...list.map((h) => {
            const li = el("li");
            const result = h.status === "running" ? "running" : String(h.conclusion);
            li.dataset.run = "";
            li.dataset.result = result;
            const mark = el("span", "", h.status === "running" ? "…" : result === "pass" ? "✓" : result === "fail" ? "✗" : "–");
            mark.dataset.mark = "";
            const words = el("span");
            say(words, [
              link(place(h), h.url),
              el("span", "growing-sha", short(h.sha)),
              h.failingFirst ? (result === "pass" ? "failing first, as expected" : "failing first") : h.status === "running" ? "running" : (SAID[result] ?? ""),
              ago(h.at),
            ]);
            li.append(mark, " ", words);
            return li;
          }),
        );
      }
    }
  }

  // ---- polling -------------------------------------------------------------------------------
  let open = false, busy = false, timer = 0;
  let poll = POLL, quiet = 0, last = "", fetched = 0;
  const live = () => open && document.visibilityState === "visible";
  const plan = (ms: number) => {
    clearTimeout(timer);
    if (live()) timer = window.setTimeout(tick, ms);
  };
  async function tick() {
    if (busy || !live()) return;
    busy = true;
    fetched = Date.now();
    let reply: Json | null = null;
    try {
      const res = await fetch("/api/growing", { cache: "no-store" });
      if (res.ok) reply = await res.json();
    } catch { /* drawn as "can't reach" */ }
    busy = false;
    if (reply && typeof reply === "object" && reply.v === 1) {
      poll = Math.max(1, Number(reply.poll) || POLL);
      const { fetchedAt: _, ...rest } = reply;
      const text = JSON.stringify(rest);
      // The same good reply again: wait twice as long, up to 8 times. Any change: back to `poll`.
      quiet = text === last && reply.state !== "unavailable" && !reply.stale ? Math.min(quiet + 1, 3) : 0;
      last = text;
    } else {
      reply = null;
      quiet = Math.min(quiet + 1, 3);
    }
    draw(reply);
    plan(poll * 2 ** quiet * 1000);
  }
  // Opening the tab, or the page showing again: fetch now if a poll is due, else when it is.
  const wake = () => {
    if (!live()) return clearTimeout(timer);
    quiet = 0;
    plan(Math.max(0, fetched + poll * 1000 - Date.now()));
  };
  document.addEventListener("visibilitychange", wake);

  return {
    set(now: boolean) {
      open = now;
      wake();
    },
  };
}
