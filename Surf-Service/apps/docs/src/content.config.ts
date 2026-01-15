import { z, defineCollection } from "astro:content";
import { glob } from "astro/loaders";

const docsCollection = defineCollection({
  loader: glob({
    pattern: "**/*.mdx",
    base: "./src/content/docs",
  }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    order: z.number().optional(),
  }),
});

export const collections = {
  docs: docsCollection,
};




