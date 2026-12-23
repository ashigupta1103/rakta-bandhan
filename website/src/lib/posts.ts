import { getCollection } from 'astro:content';

/** Published articles, newest first. Drafts show only while developing. */
export const getPosts = async () =>
  (await getCollection('blog', (p) => import.meta.env.DEV || !p.data.draft)).sort(
    (a, b) => +b.data.published - +a.data.published || Number(b.data.featured) - Number(a.data.featured) || a.data.title.localeCompare(b.data.title),
  );
