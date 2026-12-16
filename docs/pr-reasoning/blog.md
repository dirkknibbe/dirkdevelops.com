# Reasoning: add a blog (`/blog`) to the Astro site

## What this PR does

Adds the `/blog` index and `/blog/<slug>/` post pages that the April revamp spec planned
(`docs/superpowers/specs/2026-04-09-portfolio-revamp-design.md`, lines 63–64 and 197), with
a draft mode so posts can be reviewed on a Vercel preview before they go public. It ships
no posts. Production output is unchanged except for the nav (section anchors now work from
any page) and a canonical URL tag.

## Choices

### 1. Astro content collections with the glob loader

```ts
// site/src/content.config.ts
const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    draft: z.boolean().default(false),
    tags: z.array(z.string()).default([]),
  }),
});
```

- **Why:** it is what the spec named ("Astro content collections, easy to author"), it needs
  no new dependency, and the schema fails the build on a post with a bad date or a missing
  title instead of rendering a broken page.
- **Considered:** MDX (`@astrojs/mdx`). Not needed until a post wants an interactive
  component; adding it later is one integration and a file extension. A headless CMS: more
  moving parts for one author who writes in Markdown.
- `z` comes from `astro/zod`, the re-export the Astro docs name, so it matches the Zod
  version Astro itself uses.

### 2. Drafts fail closed

```ts
// site/src/lib/posts.ts
export const showDrafts: boolean =
  import.meta.env.DEV || process.env.VERCEL_ENV === 'preview';
```

- **Why:** a post marked `draft: true` should never reach dirkdevelops.com by accident. Drafts
  appear only in `astro dev` and on Vercel preview deployments, which this project keeps
  behind Vercel Authentication. Every other case, including a production build and a build
  where `VERCEL_ENV` is missing, leaves drafts out.
- Draft pages are not just hidden from the list: `getStaticPaths` uses the same filter, so a
  draft's HTML is never built in production.
- Publishing a post is a one-line change: `draft: false`.
- **Trade-off:** a local `astro build && astro preview` hides drafts, because it is not dev and
  has no `VERCEL_ENV`. Use `astro dev` to see drafts locally, or set `VERCEL_ENV=preview`.
- **Considered:** a separate `drafts/` folder. Moving a file to publish loses its history and
  is easier to get wrong than flipping a flag.

### 3. One `getPosts()` helper used everywhere

The index, the post routes and the nav all call `getPosts()`, so they cannot disagree about
which posts exist. It also sorts newest first, since collection order is not guaranteed.

### 4. Nav works from every page; Writing link appears only when there is something to read

```astro
const base = isHome ? '' : '/';
const hasPosts = (await getPosts()).length > 0;
...
<a href={`${base}#projects`}>Projects</a>
{hasPosts && <a href="/blog/">Writing</a>}
```

- **Why:** the existing links are bare `#projects` anchors, which do nothing on `/blog`. On
  other pages they now point to `/#projects`. The home page keeps the bare anchors so smooth
  scrolling is unchanged.
- The Writing link stays hidden in production until the first post is published, so merging
  this PR does not add a link to an empty page.

### 5. Layout: dot nav only on the home page, per-page Open Graph data

```astro
const isHome = Astro.url.pathname === '/';
const canonical = new URL(Astro.url.pathname, Astro.site).href;
...
<meta property="og:type" content={type} />
<meta property="og:url" content={canonical} />
<link rel="canonical" href={canonical} />
{isHome && <DotNav />}
```

- The dot nav tracks the home page sections, so on a post it would show five dots for
  sections that are not there.
- `og:url` was hard-coded to the home page, so every shared post link would have claimed to be
  the home page. It is now the page's own URL, built from `site: 'https://dirkdevelops.com'`
  in `astro.config.mjs`. Posts set `og:type` to `article`.
- The pretext and ASCII background scripts stay on every page; both already guard on the
  elements they look for.

### 6. Styling reuses the site's tokens

All new CSS uses the existing custom properties (`--bg`, `--surface`, `--accent`,
`--font-serif`, `--ease-out`) and patterns (`.section-label`, `.project-tags`,
`.contact-link`), per `.impeccable.md`: near-black zinc palette, Inter body, Playfair italic
for emphasis, no new colors. Body text is 17px at a 680px measure for comfortable long-form
reading. On narrow phones the nav gap tightens so six links fit.

## Not in this PR

- RSS feed (`@astrojs/rss`): worth adding with the first published post; it is a new dependency.
- OG images per post.
- Any post content. Posts arrive in their own PRs.

## How to check

- Vercel preview for this branch: `/blog/` shows "The first post is on its way." and the nav
  has no Writing link (no posts yet). Home page unchanged.
- With a draft post added on a preview: it appears with a Draft badge and banner; the same
  commit on production would not build it.
