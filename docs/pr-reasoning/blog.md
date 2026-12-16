# Reasoning: add a blog (`/blog`) to the Astro site

## What this PR does

Adds the `/blog` index and `/blog/<slug>/` post pages that the April revamp spec planned
(`docs/superpowers/specs/2026-04-09-portfolio-revamp-design.md`, lines 63–64 and 197), with
a draft mode so posts can be reviewed on a Vercel preview before they go public. It ships
no posts. What changes in production:

- A new `/blog/` page with an empty state ("The first post is on its way."). Nothing links to it
  until the first post is published.
- The nav: on pages other than home, section links point to `/#section`. Links on the home page
  itself are unchanged.
- Head tags on every page: `og:url` becomes the page's own URL (on the home page
  `https://dirkdevelops.com/`, with a trailing slash), plus `og:type` and a canonical link.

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

- **Why:** a post marked `draft: true` should not appear on dirkdevelops.com. Drafts
  appear only in `astro dev` and on Vercel preview deployments. This project's Deployment
  Protection is Vercel Authentication on all deployments except custom domains, so a preview
  URL opens only for the account owner (checked in the project settings on 2026-12-16). Every
  other case, including a production build and a build where `VERCEL_ENV` is missing, leaves
  drafts out.
- A draft page also gets `<meta name="robots" content="noindex">`, in case a preview link is
  ever shared.
- **Not secret:** the repo is public, so a draft pushed to any branch can be read on GitHub.
  Draft mode keeps a post off the live site, not private. Review an unfinished post with
  `astro dev` or outside the repo, and push it only when its text is fine to be seen.
- **Caveats:** never promote a preview deployment that contains drafts to production; publish by
  setting `draft: false` and merging, so production builds from `main`. And do not give a
  preview branch a custom domain while drafts exist, because custom domains skip Vercel
  Authentication here.
- Draft pages are not just hidden from the list: `getStaticPaths` uses the same filter, so a
  draft's HTML is never built in production. Images a draft references may still be emitted to
  `dist/_astro/` under hashed, unlinked names, so keep a draft's images out of the content
  folder until it is published.
- Publishing a post is a one-line change: `draft: false`.
- **Trade-off:** a local `astro build && astro preview` hides drafts, because it is not dev and
  has no `VERCEL_ENV`. Use `astro dev` to see drafts locally, or set `VERCEL_ENV=preview`.
- **Considered:** a separate `drafts/` folder. Moving a file to publish loses its history and
  is easier to get wrong than flipping a flag.

### 3. A rest route, `[...slug].astro`

The glob loader gives a post in a subfolder an id with a slash (`series/part-1`). A single
`[slug]` param cannot hold a slash and the build would fail, so the route is `[...slug]`.
Flat files still map to `/blog/<file-name>/`.

### 4. One `getPosts()` helper used everywhere

The index, the post routes and the nav all call `getPosts()`, so they cannot disagree about
which posts exist. It also sorts newest first, since collection order is not guaranteed.

### 5. Nav works from every page; Writing link appears only when there is something to read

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

### 6. Layout: dot nav only on the home page, per-page Open Graph data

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
- The pretext and ASCII background scripts stay on every page. `pretext-scroll` only touches
  `.section-label` and `.project-card` elements it finds; the ASCII background injects its own
  `aria-hidden` layer behind the content.
- DotNav also runs the `.reveal` scroll observer, so `.reveal` only works on the home page. The
  blog pages do not use it, and a comment in the layout says so.

### 7. Styling reuses the site's tokens

All new CSS uses the existing custom properties (`--bg`, `--surface`, `--accent`,
`--font-serif`, `--ease-out`) and patterns (`.section-label`, `.project-tags`,
`.contact-link`), per `.impeccable.md`: near-black zinc palette, Inter body, Playfair italic
for emphasis, no new colors. Body text is 17px in a 600px column (680px max width minus
padding) for comfortable long-form reading.

- **Contrast:** dates, reading time, post tags and list numbers use `--text-secondary`, and the
  back link uses `--accent`. `--text-muted` is only about 1.9:1 on the background, too low for
  text people need to read. The small "Writing" label above the index title stays muted, as
  section labels are on the home page, because it is decoration; the title says the same.
- **Long-form edge cases:** images scale to the column, wide tables scroll sideways (by setting
  `display: block` on the table, which can weaken table semantics in some older screen reader
  pairings; a wrapper element via a rehype plugin is the fix if a post ever needs a data table), long words
  and URLs wrap, headings clear the fixed nav when linked to, and Markdown footnotes (which
  render as a `<section>`) are reset so they do not inherit the full-screen home-page section
  layout.
- **Accessible list:** each post's link sits on its title, and a stretched `::after` makes the
  whole row clickable, so a screen reader hears the title instead of the date, time and
  summary run together. The keyboard focus ring is drawn on that stretched area, so it works
  without `:has()`. The `ol` has
  `role="list"` because Safari drops list semantics when `list-style` is none.
- **Narrow phones:** the nav gap tightens to 14px under 480px and 10px under 360px so all
  six links fit on a 320px screen.

## Not in this PR

- RSS feed (`@astrojs/rss`): worth adding with the first published post; it is a new dependency.
- OG images per post.
- Any post content. Posts arrive in their own PRs.

## How to check

- `src/content/blog/.gitkeep` keeps the collection folder in git, so builds do not warn that
  it is missing. The loader only reads `*.md`.
- Vercel preview for this branch: `/blog/` shows "The first post is on its way." and the nav
  has no Writing link (no posts yet). Home page unchanged.
- With a draft post added on a preview: it appears with a Draft badge and banner; the same
  commit on production would not build it.
