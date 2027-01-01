/**
 * Comment Reply Button — trusted native EmDash plugin.
 *
 * Adds a per-comment "Reply" action to post pages by injecting a small
 * first-party script and stylesheet through the `page:fragments` hook, which
 * only native plugins can use. This keeps the site template untouched: the
 * post page and layout need no Reply component, only EmDash's standard
 * `<EmDashHead />` / `<EmDashBodyEnd />` insertion points (already present in
 * the upstream layout).
 *
 * The injected script posts replies to the public comments API with
 * `parentId` set to the clicked comment. See `comment-reply-ui.client.js`.
 */

import { definePlugin } from "emdash";
import replyScript from "./comment-reply-ui.client.js?raw";
import replyStyles from "./comment-reply-ui.css?raw";
import { COMMENT_REPLY_UI_MESSAGES, resolveCommentLocale } from "./comment-i18n-lib";

export const PLUGIN_ID = "comment-reply-ui";
export const PLUGIN_VERSION = "1.2.0";

const STYLE_TAG = `<style data-emdash-plugin="${PLUGIN_ID}">\n${replyStyles}\n</style>`;
// The client file is already a complete IIFE; inject it verbatim.

export function createPlugin(_options: Record<string, unknown> = {}) {
	return definePlugin({
		id: PLUGIN_ID,
		displayName: "Comment Reply Button",
		description: "Adds a Reply action to each comment on post pages.",
		version: PLUGIN_VERSION,
		capabilities: [
			// Required to register the page:fragments hook.
			"hooks.page-fragments:register",
		],
		hooks: {
			"page:fragments": {
				priority: 100,
				timeout: 5_000,
				errorPolicy: "continue",
				handler: (event, ctx) => {
					// Only post pages render the comment thread.
					const page = event.page;
					if (page.kind !== "content" || page.pageType !== "article") return null;
					if (page.content?.collection !== "posts") return null;
					const locale = resolveCommentLocale(page.locale ?? ctx.site?.locale);
					const config = {
						locale,
						messages: COMMENT_REPLY_UI_MESSAGES[locale],
					};

					return [
						{
							kind: "html",
							placement: "head",
							html: STYLE_TAG,
							key: `${PLUGIN_ID}-style`,
						},
						{
							kind: "inline-script",
							placement: "body:end",
							code: `window.__commentReplyUiConfig = ${serializeForInlineScript(config)};\n${replyScript}`,
							attributes: { "data-emdash-plugin": PLUGIN_ID },
							key: `${PLUGIN_ID}-script`,
						},
					];
				},
			},
		},
	});
}

export default createPlugin;

/** JSON safe to embed inside an inline <script> (no closing-tag / line-separator breakouts). */
function serializeForInlineScript(value: unknown): string {
	return JSON.stringify(value)
		.replace(/</g, "\\u003c")
		.replace(/>/g, "\\u003e")
		.replace(/&/g, "\\u0026")
		.replace(/\u2028/g, "\\u2028")
		.replace(/\u2029/g, "\\u2029");
}
