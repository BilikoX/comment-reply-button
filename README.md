# Comment Reply Button

A trusted native plugin for [EmDash CMS](https://emdashcms.com) that adds a per-comment **Reply** action to the comment thread on post pages.

EmDash ships with threaded comments and a top-level comment form, but there is no way to reply to a specific comment from the frontend. This plugin fills that gap: every comment gets a Reply button that opens an inline reply form beneath it and submits the reply with `parentId` set to the clicked comment.

## Why is this native-only?

The plugin injects a small first-party script and stylesheet with EmDash's `page:fragments` hook. EmDash only invokes `page:fragments` for trusted native plugins — sandboxed plugins cannot contribute page fragments. That is why this plugin is registered with `format: "native"` in `astro.config.mjs` and cannot be published to the plugin registry.

The upside is that the site template stays untouched: no `Reply` component to import, no edits to `src/pages/posts/[slug].astro` or the layout.

## Trust & security model

This is a **trusted native** plugin: EmDash bundles it into your Worker and it runs with the **same privileges as the Worker** (it is not sandboxed by EmDash). The `capabilities` list documents which host APIs the plugin uses, but for native plugins it is **not an isolation boundary**. Review the source before installing, install only from a repository you trust, and **pin a commit or tag** rather than tracking a moving branch in production. Bundling into your own Worker from an audited commit is the trust boundary.

## Requirements

- EmDash 1.8+ (tested with 1.8.0; the hook was available in this version).
- A theme layout that renders `<EmDashHead />` and `<EmDashBodyEnd />` from `emdash/ui/hooks` with the public page context. The official `blog-cloudflare` template does this already.
- EmDash's built-in comments on post pages (`<Comments threaded />` and `<CommentForm />`).

## Install

### As a package (recommended)

1. Add the plugin as a GitHub dependency. **Pin a commit or tag** for reproducible, reviewable installs:

```json
{
	"dependencies": {
		"comment-reply-button": "github:BilikoX/comment-reply-button#<commit-or-tag>"
	}
}
```

Omit the ref (`"github:BilikoX/comment-reply-button"`) only if you deliberately want every install to track the default branch.

Run `pnpm install` (or npm/yarn equivalent).

2. Register the plugin in `astro.config.mjs`:

```js
emdash({
	// database, storage, ...
	plugins: [
		{
			id: "comment-reply-ui",
			displayName: "Comment Reply Button",
			description: "Adds a Reply action to each comment on post pages.",
			version: "1.2.0",
			format: "native",
			entrypoint: "comment-reply-button/plugin",
		},
	],
});
```

3. Development note: this package's entry is TypeScript source, so Vite's dev dependency optimizer may fail to pre-bundle it. Add it to `optimizeDeps.exclude` (not needed for production builds):

```js
export default defineConfig({
	// ...
	vite: {
		optimizeDeps: {
			exclude: ["comment-reply-button"],
		},
	},
});
```

4. Redeploy the site.

### Manual copy (alternative)

1. Copy the files in [`src/`](src/) into your site's `src/plugins/` directory:

   - `comment-reply-ui.ts` — the plugin (hook registration)
   - `comment-reply-ui.client.js` — the browser script
   - `comment-reply-ui.css` — the styles
   - `comment-i18n-lib.ts` — zh/en UI dictionary
   - `raw-imports.d.ts` — TypeScript types for Vite `?raw` imports

2. Register the plugin with `format: "native"` and the local entrypoint (`./src/plugins/comment-reply-ui.ts`) as in the package example above.

## Usage

### For readers

- Every comment gets a **Reply** button. Clicking it opens an inline reply form under that comment; clicking it again (or pressing Escape / Cancel) closes it.
- Signed-in commenters reuse their session identity. Otherwise the name and email inputs are prefilled from the main comment form.
- Submitting a reply posts JSON (`authorName`, `authorEmail`, `body`, `parentId`) to EmDash's public comments endpoint.
- When the reply is approved immediately, the page reloads and jumps to `#comment-<id>`. If it is held for moderation, the form shows a confirmation instead.

### For site owners

- No configuration is needed. Moderation and closing rules follow the collection's native comment settings.
- Replies are stored as normal EmDash replies; the site's template must render `<Comments threaded />` (the official blog template already does).
- **Turnstile**: if the site passes `turnstileSiteKey` to EmDash's main `<CommentForm>` (and configures the `EMDASH_TURNSTILE_SECRET_KEY` / `TURNSTILE_SECRET_KEY` Worker secret), this plugin detects the main form's `.cf-turnstile[data-sitekey]` and renders a dedicated widget inside every reply form. Replies wait for a fresh token (`turnstileToken`), reset the widget after each attempt, and remove it when the form closes. No extra configuration is needed in this plugin.
- Optional companions:
  - [`comment-images`](https://github.com/BilikoX/comment-images) — image uploads/preview in both the main form and this plugin's reply form.
  - [`comment-reply-notify`](https://github.com/BilikoX/comment-reply-notify) — emails the parent comment author when someone replies.

## How it works

- The `page:fragments` hook runs for public pages and returns contributions only when `page.kind === "content"`, `page.pageType === "article"` and `page.content.collection === "posts"`.
- It injects a `<style data-emdash-plugin="comment-reply-ui">` into the head and an inline `<script data-emdash-plugin="comment-reply-ui">` at the end of the body.
- The script finds the comment thread (`[data-ec-comments]`) and the main form (`form[data-ec-comment-form]`), appends a **Reply** button to every `article.ec-comment[data-comment-id]`, and opens a form directly under that comment.
- Replies are posted as JSON (`authorName`, `authorEmail`, `body`, `parentId`) to the comments endpoint discovered from the main form, with the `X-EmDash-Request: 1` header.
- When the reply is approved immediately, the page reloads and jumps to `#comment-<id>`; if it is held for moderation, a short confirmation is shown instead.
- Signed-in commenters reuse their session identity; otherwise the name and email inputs are prefilled from the main comment form.

The UI follows the page locale (or the site locale): Simplified Chinese and English dictionaries live in `src/comment-i18n-lib.ts`; other locales fall back to English.

## Security notes

- The injected markup is static and contains no user or request data.
- The script only talks to the site's own comments endpoint; it makes no third-party requests.
- Dynamic text is written with `textContent` / DOM APIs, never `innerHTML`.
- The hook's `page:fragments` capability (`hooks.page-fragments:register`) is declared in `definePlugin()`.

## Related

- [`comment-images`](https://github.com/BilikoX/comment-images) — trusted native plugin for image comments (auto-enhances reply forms).
- [`comment-reply-notify`](https://github.com/BilikoX/comment-reply-notify) — the companion plugin that emails a comment author when someone replies to them (native entry available at `comment-reply-notify/native`).
- Used on [biliko.net](https://biliko.net).

## License

MIT
