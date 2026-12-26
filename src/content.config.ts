import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

// Each blog is a Markdown file in src/content/blogs.
const blogs = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/blogs" }),
  schema: z.object({
    title: z.string(),
    summary: z.string(), // the short line in the list
    description: z.string(), // the intro under the title
    section: z.string(), // the heading it sits under in the list
    order: z.number(),
    // Its tiles on the wheel. The first one also stands for the blog everywhere else.
    // `icon` is a file in src/icons/blogs, `color` a color at the end of src/styles/global.css.
    tiles: z.array(z.object({ icon: z.string(), color: z.string() })).min(1),
  }),
});

export const collections = { blogs };
