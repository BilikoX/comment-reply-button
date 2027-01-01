/**
 * Client code for the Comment Reply Button native plugin.
 *
 * Injected into post pages as an inline script via the `page:fragments` hook
 * (see `comment-reply-ui.ts`). Adds a per-comment "Reply" action to the
 * comment thread rendered by `<Comments threaded />` and posts the reply
 * through the public comments API with `parentId` set to the clicked comment.
 *
 * Kept as plain, self-contained JavaScript so it does not depend on any
 * bundled module or host component.
 */
(() => {
	const CONFIG = window.__commentReplyUiConfig || {};
	const MESSAGES = CONFIG.messages || {};
	const t = (key, fallback) => {
		const value = MESSAGES[key];
		return typeof value === "string" ? value : fallback;
	};

	const section = document.querySelector("[data-ec-comments]");
	const mainForm = document.querySelector("form[data-ec-comment-form]");

	if (!(section instanceof HTMLElement && mainForm instanceof HTMLFormElement)) return;

	const endpoint = mainForm.dataset.endpoint || "";
	const signedInName = (mainForm.dataset.userName || "").trim();
	const signedInEmail = (mainForm.dataset.userEmail || "").trim();
	const mainNameInput = mainForm.querySelector('input[name="authorName"]');
	const mainEmailInput = mainForm.querySelector('input[name="authorEmail"]');
	// EmDash's optional Turnstile integration renders `.cf-turnstile` in the
	// main form only when the theme passes `turnstileSiteKey`. When present,
	// each reply form gets its own widget and sends a fresh turnstileToken.
	const turnstileHost = mainForm.querySelector(".cf-turnstile[data-sitekey]");
	const turnstileSiteKey =
		turnstileHost instanceof HTMLElement ? turnstileHost.dataset.sitekey || "" : "";

	/** @type {{ form: HTMLFormElement, toggle: HTMLButtonElement, article: HTMLElement, cleanup?: () => void } | null} */
	let openReply = null;

	function closeOpenReply(restoreFocus) {
		if (!openReply) return;
		const { form, toggle, cleanup } = openReply;
		if (cleanup) cleanup();
		form.remove();
		toggle.setAttribute("aria-expanded", "false");
		toggle.removeAttribute("aria-controls");
		openReply = null;
		if (restoreFocus) toggle.focus();
	}

	function makeInput(type, name, placeholder, value, maxLength, autocomplete) {
		const input = document.createElement("input");
		input.type = type;
		input.name = name;
		input.placeholder = placeholder;
		input.required = true;
		input.maxLength = maxLength;
		input.autocomplete = autocomplete;
		input.value = value || "";
		return input;
	}

	function makeField(labelText, control) {
		const label = document.createElement("label");
		label.className = "ec-reply-field";
		const caption = document.createElement("span");
		caption.textContent = labelText;
		label.append(caption, control);
		return label;
	}

	/**
	 * Render a Turnstile widget for a reply form and hand back the current
	 * token. The widget is created explicitly (not via implicit rendering)
	 * because reply forms are added after the page and after api.js loaded.
	 * `turnstile.reset()` is required after each attempt since tokens are
	 * single-use.
	 */
	function setupReplyTurnstile(container, status) {
		let widgetId = null;
		let tokenValue = "";
		let closed = false;
		let timer = null;
		const clearTimer = () => {
			if (timer !== null) {
				window.clearInterval(timer);
				timer = null;
			}
		};
		const render = () => {
			if (closed || widgetId !== null) return true;
			if (!(window.turnstile && typeof window.turnstile.render === "function")) return false;
			try {
				widgetId = window.turnstile.render(container, {
					sitekey: turnstileSiteKey,
					theme: "auto",
					callback: (token) => {
						tokenValue = String(token || "");
					},
					"expired-callback": () => {
						tokenValue = "";
					},
					"error-callback": () => {
						tokenValue = "";
					},
				});
			} catch (_error) {
				status.textContent = t("turnstileError", "Verification could not be loaded.");
			}
			return true;
		};
		if (!render()) {
			let attempts = 0;
			timer = window.setInterval(() => {
				attempts++;
				if (render()) {
					clearTimer();
					return;
				}
				if (attempts > 100) {
					clearTimer();
					status.textContent = t("turnstileError", "Verification could not be loaded.");
				}
			}, 100);
		}
		return {
			getToken: () => tokenValue,
			reset: () => {
				tokenValue = "";
				if (widgetId !== null && window.turnstile && typeof window.turnstile.reset === "function") {
					try {
						window.turnstile.reset(widgetId);
					} catch (_error) {
						// ignore
					}
				}
			},
			destroy: () => {
				closed = true;
				clearTimer();
				tokenValue = "";
				if (widgetId !== null && window.turnstile && typeof window.turnstile.remove === "function") {
					try {
						window.turnstile.remove(widgetId);
					} catch (_error) {
						// ignore
					}
				}
				widgetId = null;
			},
		};
	}

	function openReplyForm(article, toggle, commentId, authorName) {
		if (openReply && openReply.article === article) {
			closeOpenReply(true);
			return;
		}
		closeOpenReply(false);

		const form = document.createElement("form");
		form.className = "ec-reply-form";
		form.id = "ec-reply-form-" + commentId.replace(/[^A-Za-z0-9_-]/g, "-");
		form.dataset.ecReplyForm = "";
		form.dataset.parentId = commentId;

		const context = document.createElement("p");
		context.className = "ec-reply-context";
		context.append(t("replyingTo", "Replying to "));
		const author = document.createElement("strong");
		author.textContent = authorName || t("thisComment", "this comment");
		context.append(author);

		let nameInput = null;
		let emailInput = null;
		const identity = document.createElement("div");

		if (signedInName || signedInEmail) {
			identity.className = "ec-reply-user";
			identity.textContent = signedInEmail
				? `${signedInName} · ${signedInEmail}`
				: signedInName;
		} else {
			identity.className = "ec-reply-fields";
			nameInput = makeInput(
				"text",
				"authorName",
				t("name", "Name"),
				mainNameInput instanceof HTMLInputElement ? mainNameInput.value : "",
				100,
				"name",
			);
			emailInput = makeInput(
				"email",
				"authorEmail",
				t("email", "Email"),
				mainEmailInput instanceof HTMLInputElement ? mainEmailInput.value : "",
				254,
				"email",
			);
			identity.append(
				makeField(t("name", "Name"), nameInput),
				makeField(t("email", "Email"), emailInput),
			);
		}

		const textarea = document.createElement("textarea");
		textarea.name = "body";
		textarea.rows = 3;
		textarea.required = true;
		textarea.maxLength = 5000;
		textarea.placeholder = t("placeholder", "Write a reply…");

		const actions = document.createElement("div");
		actions.className = "ec-reply-actions";
		const submit = document.createElement("button");
		submit.type = "submit";
		submit.className = "ec-reply-submit";
		submit.textContent = t("postReply", "Post Reply");
		const cancel = document.createElement("button");
		cancel.type = "button";
		cancel.className = "ec-reply-cancel";
		cancel.textContent = t("cancel", "Cancel");
		actions.append(submit, cancel);

		const status = document.createElement("div");
		status.className = "ec-reply-status";
		status.setAttribute("role", "status");
		status.setAttribute("aria-live", "polite");

		const turnstileContainer = document.createElement("div");
		turnstileContainer.className = "ec-reply-turnstile";
		if (turnstileSiteKey) {
			form.append(
				context,
				identity,
				makeField(t("comment", "Comment"), textarea),
				turnstileContainer,
				actions,
				status,
			);
		} else {
			form.append(
				context,
				identity,
				makeField(t("comment", "Comment"), textarea),
				actions,
				status,
			);
		}

		// Place the form right under the comment's own content, above any nested replies.
		const anchor =
			article.querySelector(":scope > .ec-comment-actions") ||
			article.querySelector(":scope > .ec-comment-body");
		if (anchor) anchor.after(form);
		else article.append(form);

		toggle.setAttribute("aria-expanded", "true");
		toggle.setAttribute("aria-controls", form.id);
		openReply = { form, toggle, article };
		const replyTurnstile = turnstileSiteKey
			? setupReplyTurnstile(turnstileContainer, status)
			: null;
		if (replyTurnstile) openReply.cleanup = () => replyTurnstile.destroy();

		cancel.addEventListener("click", () => closeOpenReply(true));
		form.addEventListener("keydown", (event) => {
			if (event.key === "Escape") {
				event.preventDefault();
				closeOpenReply(true);
			}
		});

		form.addEventListener("submit", async (event) => {
			event.preventDefault();
			if (!endpoint) return;

			const authorName = signedInName || (nameInput ? nameInput.value.trim() : "");
			const authorEmail = signedInEmail || (emailInput ? emailInput.value.trim() : "");
			const text = textarea.value.trim();
			if (!text) return;
			if (replyTurnstile && !replyTurnstile.getToken()) {
				status.textContent = t(
					"turnstileRequired",
					"Please complete the verification before posting.",
				);
				status.classList.add("ec-reply-error");
				return;
			}

			status.textContent = "";
			status.className = "ec-reply-status";
			submit.disabled = true;
			const idleLabel = submit.textContent || t("postReply", "Post Reply");
			submit.textContent = t("submitting", "Submitting…");

			try {
				const response = await fetch(endpoint, {
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						"X-EmDash-Request": "1",
					},
					body: JSON.stringify({
						authorName,
						authorEmail,
						body: text,
						parentId: commentId,
						...(replyTurnstile ? { turnstileToken: replyTurnstile.getToken() } : {}),
					}),
				});

				let result = null;
				try {
					result = await response.json();
				} catch {
					result = null;
				}

				if (!response.ok) {
					const message =
						(result && result.error && result.error.message) ||
						(result && result.message) ||
						t("submitFailed", "Failed to submit reply.");
					status.textContent = message;
					status.classList.add("ec-reply-error");
					return;
				}

				const data = (result && result.data) || {};
				if (data.status === "approved") {
					status.textContent = t("replyPosted", "Reply posted");
					status.classList.add("ec-reply-success");
					const newId =
						typeof data.id === "string" && /^[A-Za-z0-9_-]+$/.test(data.id) ? data.id : "";
					// Comments render on the server, so reload to show the new reply and jump to it.
					window.setTimeout(() => {
						if (newId) history.replaceState(null, "", "#comment-" + newId);
						window.location.reload();
					}, 600);
					return;
				}

				status.textContent = t("replyPending", "Reply submitted for review");
				status.classList.add("ec-reply-success");
				textarea.value = "";
			} catch {
				status.textContent = t("networkError", "Network error. Please try again.");
				status.classList.add("ec-reply-error");
			} finally {
				submit.disabled = false;
				submit.textContent = idleLabel;
				if (replyTurnstile) replyTurnstile.reset();
			}
		});

		textarea.focus();
	}

	section.querySelectorAll("article.ec-comment[data-comment-id]").forEach((article) => {
		const commentId = article.getAttribute("data-comment-id");
		if (!commentId) return;

		const authorEl = article.querySelector(":scope > .ec-comment-header .ec-comment-author");
		let authorName = "";
		if (authorEl) {
			const clone = authorEl.cloneNode(true);
			clone.querySelectorAll(".ec-comment-badge").forEach((badge) => badge.remove());
			authorName = (clone.textContent || "").trim();
		}

		let actions = article.querySelector(":scope > .ec-comment-actions");
		if (!actions) {
			actions = document.createElement("div");
			actions.className = "ec-comment-actions";
			const body = article.querySelector(":scope > .ec-comment-body");
			if (body) body.after(actions);
			else article.prepend(actions);
		}

		const toggle = document.createElement("button");
		toggle.type = "button";
		toggle.className = "ec-reply-toggle";
		toggle.textContent = t("reply", "Reply");
		toggle.setAttribute("aria-expanded", "false");
		toggle.addEventListener("click", () => openReplyForm(article, toggle, commentId, authorName));
		actions.append(toggle);
	});
})();
