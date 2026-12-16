import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'blog'>;

/**
 * Drafts are built only on the local dev server and on Vercel preview
 * deployments. Anything else, including a production build or a build
 * where VERCEL_ENV is missing, leaves drafts out. Fails closed.
 * This keeps drafts off the live site; it does not make them secret,
 * because the repo is public.
 */
export const showDrafts: boolean =
  import.meta.env.DEV || process.env.VERCEL_ENV === 'preview';

/** Visible posts, newest first. */
export async function getPosts(): Promise<Post[]> {
  const posts = await getCollection('blog', ({ data }) => showDrafts || !data.draft);
  return posts.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/** Rough reading time at 230 words a minute. */
export function readingMinutes(body: string | undefined): number {
  const words = (body ?? '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 230));
}
