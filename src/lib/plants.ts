// Plants and the notes they hold (spec 015): one place that reads both collections, checks
// every note's plant exists, and puts things in the orders the pages use.
import { getCollection, type CollectionEntry } from "astro:content";

export type Note = CollectionEntry<"notes">;
export type Plant = CollectionEntry<"plants"> & { notes: Note[]; latest: Date };

const at = (n: Note) => (n.data.updated ?? n.data.date).valueOf();
// A plant's notes read like a story: oldest first.
const oldestFirst = (a: Note, b: Note) => a.data.date.valueOf() - b.data.date.valueOf() || a.id.localeCompare(b.id);

let cache: Promise<{ plants: Plant[]; notes: Note[] }> | undefined;

// Every plant with its notes (oldest first), plants with the most recently updated note
// first (by the notes' dates only; a plant with no notes yet goes last); and every note,
// newest first. Throws (failing the build) when a note names a plant that has no file: Astro
// doesn't check references to missing entries itself (eval E76). Read once per build; in dev,
// every time, so an edited note or plant shows without restarting the server.
export function garden() {
  if (import.meta.env.DEV) return load();
  return (cache ??= load());
}

async function load() {
  const [plantEntries, notes] = await Promise.all([getCollection("plants"), getCollection("notes")]);
  const byId = new Map(plantEntries.map((p) => [p.id, p]));
  for (const n of notes) {
    if (!byId.has(n.data.plant.id))
      throw new Error(`src/content/notes/${n.id}.md: plant "${n.data.plant.id}" has no file in src/content/plants/ (the note's \`plant:\` must name one)`);
  }
  const plants: Plant[] = plantEntries.map((p) => {
    const own = notes.filter((n) => n.data.plant.id === p.id).sort(oldestFirst);
    const latest = new Date(own.length ? Math.max(...own.map(at)) : 0);
    return { ...p, notes: own, latest };
  });
  plants.sort((a, b) => b.latest.valueOf() - a.latest.valueOf() || a.id.localeCompare(b.id));
  notes.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf() || a.id.localeCompare(b.id));
  return { plants, notes };
}

export const plantOf = (plants: Plant[], n: Note) => plants.find((p) => p.id === n.data.plant.id)!;

export const fmtDate = (d: Date) =>
  d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
