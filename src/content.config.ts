import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const blogs = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/blogs" }),
  schema: z.object({
    title: z.string(),
    summary: z.string(), // the short line in the list
    description: z.string(), // the intro under the title
    section: z.string(), // the heading it sits under in the list
    order: z.number(),
    icon: z.string(), // a file in src/icons/blogs
    color: z.string(), // a color at the end of src/styles/global.css
  }),
});

export const collections = { blogs };
