import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getPosts } from '../lib/posts';

export const GET = async (context: APIContext) =>
  rss({
    title: 'Rakta Bandhan blog',
    description: 'Plain answers about giving and finding blood in India.',
    site: context.site!,
    trailingSlash: false,
    items: (await getPosts()).map((p) => ({ title: p.data.title, description: p.data.description, pubDate: p.data.published, link: `/blog/${p.id}` })),
  });
