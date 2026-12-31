# Comment Reply Button

A trusted native plugin for [EmDash CMS](https://emdashcms.com) that adds a per-comment **Reply** action to the comment thread on post pages.

EmDash ships with threaded comments and a top-level comment form, but there is no way to reply to a specific comment from the frontend. This plugin fills that gap: every comment gets a Reply button that opens an inline reply form beneath it and submits the reply with `parentId` set to the clicked comment.

## Why is this native-only?

The plugin injects a small first-party script and stylesheet with EmDash's `page:fragments` hook. EmDash only invokes `page:fragments` for trusted native plugins — sandboxed plugins cannot contribute page fragments. That is why this plugin is registered with `format: "native"` in `astro.config.mjs` and cannot be published to the plugin registry.

The upside is that the site template stays untouched: no `Reply` component to import, no edits to `src/pages/posts/[slug].astro` or the layout.

## Requirements

- EmDash 1.8+ (tested with 1.8.0; the hook was available in this version).
- A theme layout that renders `<EmDashHead />` and `<EmDashBodyEnd />` from `emdash/ui/hooks` with the public page context. The official `blog-cloudflare` template does this already.
- EmDash's built-in comments on post pages (`<Comments threaded />` and `<CommentForm />`).

## Install

1. Copy the files in [`src/`](src/) into your site's `src/plugins/` directory:

   - `comment-reply-ui.ts` — the plugin (hook registration)
   - `comment-reply-ui.client.js` — the browser script
   - `comment-reply-ui.css` — the styles
   - `raw-imports.d.ts` — TypeScript types for Vite `?raw` imports

2. Register the plugin in `astro.config.mjs`:

   ```js
   emdash({
     // database, storage, ...
     plugins: [
       {
         id: "comment-reply-ui",
         displayName: "Comment Reply Button",
         description: "Adds a Reply action to each comment on post pages.",
         version: "1.0.0",
         format: "native",
         entrypoint: fileURLToPath(
           new URL("./src/plugins/comment-reply-ui.ts", import.meta.url),
         ),
       },
     ],
   });
   ```

3. Redeploy the site.

## How it works

- The `page:fragments` hook runs for public pages and returns contributions only when `page.kind === "content"`, `page.pageType === "article"` and `page.content.collection === "posts"`.
- It injects a `<style data-emdash-plugin="comment-reply-ui">` into the head and an inline `<script data-emdash-plugin="comment-reply-ui">` at the end of the body.
- The script finds the comment thread (`[data-ec-comments]`) and the main form (`form[data-ec-comment-form]`), appends a **Reply** button to every `article.ec-comment[data-comment-id]`, and opens a form directly under that comment.
- Replies are posted as JSON (`authorName`, `authorEmail`, `body`, `parentId`) to the comments endpoint discovered from the main form, with the `X-EmDash-Request: 1` header.
- When the reply is approved immediately, the page reloads and jumps to `#comment-<id>`; if it is held for moderation, a short confirmation is shown instead.
- Signed-in commenters reuse their session identity; otherwise the name and email inputs are prefilled from the main comment form.

The UI strings are currently in English; edit `comment-reply-ui.client.js` if you want different labels.

## Security notes

- The injected markup is static and contains no user or request data.
- The script only talks to the site's own comments endpoint; it makes no third-party requests.
- Dynamic text is written with `textContent` / DOM APIs, never `innerHTML`.
- The hook's `page:fragments` capability (`hooks.page-fragments:register`) is declared in `definePlugin()`.

## Related

- [`comment-reply-notify`](https://github.com/BilikoX/comment-reply-notify) — the companion **sandboxed** plugin that emails a comment author when someone replies to them.
- Used on [biliko.net](https://biliko.net).

## License

MIT
