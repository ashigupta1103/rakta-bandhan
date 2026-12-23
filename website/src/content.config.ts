import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// One Markdown file per article in src/content/blog. The file name is the URL.
const blog = defineCollection({
  loader: glob({ base: './src/content/blog', pattern: '**/*.md' }),
  schema: z.object({
    title: z.string().max(80),
    description: z.string().max(170),
    published: z.coerce.date(),
    updated: z.coerce.date().optional(),
    topic: z.enum(['Emergencies', 'Donating', 'Blood groups', 'Our work']),
    featured: z.boolean().default(false),
    // Health articles list where each fact comes from.
    sources: z.array(z.object({ name: z.string(), url: z.url() })).default([]),
    draft: z.boolean().default(false),
  }),
});

export const collections = { blog };
