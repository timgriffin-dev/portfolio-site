import { defineCollection, reference } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

// A stage is how far along something is: for a note, the writing; for a plant, the project.
// Anything else fails the build (eval E2). Stages can go backwards (spec 015): nothing assumes
// they only grow.
export const STAGES = ["seed", "sprout", "budding", "evergreen"] as const;

// A plant is a project or topic that holds notes (spec 015). Its stage is set by hand: the
// project's current status.
const plants = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/plants" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    stage: z.enum(STAGES),
    date: z.coerce.date(), // planted
    updated: z.coerce.date().optional(),
    repos: z.array(z.string()).optional(), // "owner/name", the project's own code first
  }),
});

const notes = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/notes" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(), // planted
    updated: z.coerce.date().optional(),
    stage: z.enum(STAGES),
    plant: reference("plants"), // the plant (project or topic) this note belongs to (spec 015)
    tags: z.array(z.string()).optional(),
    repo: z.string().optional(), // "owner/name": the note's own project (or use `repos`)
    repos: z.array(z.string()).optional(), // several, the note's own project first (spec 005)
  }),
});

export const collections = { plants, notes };
