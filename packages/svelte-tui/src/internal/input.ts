// Keyboard input and focus. Keys go to the focused element and bubble up
// through its ancestors, then to global handlers registered with useKeys().
// Tab / Shift+Tab move focus between elements that have a `focusable` attribute.

import { flushSync, onDestroy } from 'svelte';
import { createSubscriber } from 'svelte/reactivity';
import { TElement, isAttached } from './nodes';

/** A shortcut to show in <KeyHelp>, e.g. `{ key: '↑/↓', label: 'move' }`. */
export type KeyHint = { key: string; label: string };

export type KeyEvent = {
	type: 'keydown';
	/** DOM-style key name: 'a', 'A', ' ', 'Enter', 'ArrowUp', 'Backspace', 'Tab', 'Escape', … */
	key: string;
	ctrl: boolean;
	meta: boolean;
	shift: boolean;
	target: TElement | null;
	currentTarget: TElement | null;
	defaultPrevented: boolean;
	preventDefault(): void;
	stopPropagation(): void;
};

export type Key = Pick<KeyEvent, 'key' | 'ctrl' | 'meta' | 'shift'>;

let root: TElement;
let focused: TElement | null = null;
let onExit: () => void = () => process.exit(0);
const globalHandlers = new Set<(e: KeyEvent) => void>();

// ---------------------------------------------------------------- parsing

const CSI_FINAL: Record<string, string> = {
	A: 'ArrowUp', B: 'ArrowDown', C: 'ArrowRight', D: 'ArrowLeft',
	H: 'Home', F: 'End', Z: 'Tab', P: 'F1', Q: 'F2', R: 'F3', S: 'F4'
};
const CSI_TILDE: Record<string, string> = {
	'1': 'Home', '2': 'Insert', '3': 'Delete', '4': 'End', '5': 'PageUp', '6': 'PageDown', '7': 'Home', '8': 'End'
};

function single(ch: string): Key {
	const key = (k: string, mods: Partial<Key> = {}): Key => ({ key: k, ctrl: false, meta: false, shift: false, ...mods });
	if (ch === '\r' || ch === '\n') return key('Enter');
	if (ch === '\t') return key('Tab');
	if (ch === '\x7f' || ch === '\b') return key('Backspace');
	if (ch === '\x1b') return key('Escape');
	const code = ch.codePointAt(0)!;
	if (code === 0) return key(' ', { ctrl: true });
	if (code < 27) return key(String.fromCharCode(code + 96), { ctrl: true });
	return key(ch, { shift: ch !== ch.toLowerCase() });
}

export function parseKeys(data: string): Key[] {
	const keys: Key[] = [];
	let i = 0;
	while (i < data.length) {
		const rest = data.slice(i);
		const m = /^\x1b[[O]([0-9;]*)([A-Za-z~])/.exec(rest);
		if (m) {
			const [params = '', mod = '1'] = m[1]!.split(';');
			const bits = Number(mod) - 1;
			const name = m[2] === '~' ? CSI_TILDE[params] : CSI_FINAL[m[2]!];
			if (name) {
				keys.push({ key: name, shift: !!(bits & 1) || m[2] === 'Z', meta: !!(bits & 2), ctrl: !!(bits & 4) });
			}
			i += m[0].length;
			continue;
		}
		// Esc + another char is Alt+char, except Esc + Esc: that's Escape followed by
		// another sequence (e.g. Esc then ← typed quickly arrive in one chunk).
		if (rest[0] === '\x1b' && rest.length > 1 && rest[1] !== '\x1b') {
			const ch = String.fromCodePoint(rest.codePointAt(1)!);
			keys.push({ ...single(ch), meta: true });
			i += 1 + ch.length;
			continue;
		}
		const ch = String.fromCodePoint(rest.codePointAt(0)!);
		keys.push(single(ch));
		i += ch.length;
	}
	return keys;
}

// ---------------------------------------------------------------- focus

function focusables(): TElement[] {
	const list: TElement[] = [];
	const walk = (el: TElement) => {
		if (el.attrs.has('focusable') && el.attrs.get('focusable') !== 'false') list.push(el);
		for (const c of el.children) if (c.kind === 'element') walk(c);
	};
	walk(root);
	return list;
}

function emit(el: TElement, type: string) {
	for (const h of el.listeners.get(type) ?? []) h({ type, target: el, currentTarget: el });
}

/** Recently focused elements, most recent last, so focus can return when something closes. */
let history: TElement[] = [];
/** Autofocus elements already handled, so each one takes focus once, when it appears. */
let autofocused = new WeakSet<TElement>();

export function focus(el: TElement | null) {
	if (el === focused) return;
	const prev = focused;
	focused = el;
	notifyHints();
	if (el) history = [...history.filter((h) => h !== el), el].slice(-20);
	if (prev) emit(prev, 'blur');
	if (el) emit(el, 'focus');
}

export function moveFocus(step: 1 | -1) {
	const list = focusables();
	if (!list.length) return focus(null);
	const i = focused ? list.indexOf(focused) : -1;
	focus(list[(i + step + list.length) % list.length]!);
}

/**
 * After each frame:
 * - a newly shown element with `autofocus` takes focus (like a prompt or dialog opening);
 * - if the focused element was removed, focus returns to the last one that's still there;
 * - otherwise, if nothing has focus, the first focusable gets it.
 */
export function ensureFocus() {
	const list = focusables();
	const fresh = list.find((el) => el.attrs.has('autofocus') && !autofocused.has(el));
	for (const el of list) if (el.attrs.has('autofocus')) autofocused.add(el);
	if (fresh) return focus(fresh);

	if (focused && !isAttached(focused, root)) {
		history = history.filter((h) => h !== focused && isAttached(h, root));
		focused = null;
		const back = history.at(-1);
		if (back) return focus(back);
	}
	if (!focused && list[0]) focus(list[0]);
}

// ---------------------------------------------------------------- dispatch

function dispatch(k: Key) {
	let stopped = false;
	const event: KeyEvent = {
		type: 'keydown',
		...k,
		target: focused,
		currentTarget: null,
		defaultPrevented: false,
		preventDefault() {
			event.defaultPrevented = true;
		},
		stopPropagation() {
			stopped = true;
		}
	};

	for (let n = focused as TElement | null; n && !stopped; n = n.parent as TElement | null) {
		if (n.kind !== 'element') continue;
		event.currentTarget = n;
		for (const h of n.listeners.get('keydown') ?? []) h(event);
	}
	event.currentTarget = null;
	if (!stopped) for (const h of globalHandlers) h(event);

	if (k.ctrl && k.key === 'c') return onExit();
	if (!event.defaultPrevented && k.key === 'Tab') moveFocus(k.shift ? -1 : 1);
}

/**
 * Handle one key press, then apply its state changes (and any focus they cause) before the
 * next one, like a browser does between events. Matters when keys arrive together, e.g. 'n'
 * then Tab: the dialog that 'n' closes must be gone before Tab moves focus.
 */
export function pressKey(k: Key) {
	dispatch(k);
	flushSync();
	ensureFocus();
}

function onData(data: string) {
	for (const k of parseKeys(data)) pressKey(k);
}

/** Point input and focus at a new app root. Also used by the test renderer, without a terminal. */
export function initInput(rootEl: TElement, exit: () => void) {
	root = rootEl;
	onExit = exit;
	focused = null;
	history = [];
	autofocused = new WeakSet();
	globalHandlers.clear();
	globalHints.clear();
}

export function startInput(rootEl: TElement, exit: () => void) {
	initInput(rootEl, exit);
	process.stdin.setEncoding('utf8');
	resumeInput();
}

export function resumeInput() {
	if (process.stdin.isTTY) process.stdin.setRawMode(true);
	process.stdin.on('data', onData);
	process.stdin.resume();
}

/** Stop reading the keyboard and leave raw mode, e.g. while another program owns the terminal. */
export function stopInput() {
	process.stdin.off('data', onData);
	if (process.stdin.isTTY) process.stdin.setRawMode(false);
	process.stdin.pause();
}

/**
 * Listen to every key press that wasn't stopped by a focused element.
 * Call during component initialisation; the handler is removed when the component is destroyed.
 */
export function useKeys(handler: (e: KeyEvent) => void, options: { help?: KeyHint[] } = {}) {
	globalHandlers.add(handler);
	const token = {};
	if (options.help) {
		globalHints.set(token, options.help);
		notifyHints();
	}
	onDestroy(() => {
		globalHandlers.delete(handler);
		if (globalHints.delete(token)) notifyHints();
	});
}

// ---------------------------------------------------------------- hints

const globalHints = new Map<object, KeyHint[]>();
let hintsChanged: (() => void) | undefined;
// Lets Svelte effects/deriveds that read activeHints() re-run when focus or hints change.
const subscribeHints = createSubscriber((update) => {
	hintsChanged = update;
	return () => (hintsChanged = undefined);
});

let notifyQueued = false;

/** Deferred to a microtask: this can be called while Svelte is applying attributes, where writing state isn't allowed. */
/** Defaults with overrides applied: a hint in `overrides` replaces the default with the same key, others are appended. */
export function mergeHints(defaults: KeyHint[], overrides: KeyHint[] = []): KeyHint[] {
	const byKey = new Map(overrides.map((h) => [h.key, h]));
	const merged = defaults.map((h) => byKey.get(h.key) ?? h);
	return [...merged, ...overrides.filter((h) => !defaults.some((d) => d.key === h.key))];
}

export function notifyHints() {
	if (notifyQueued) return;
	notifyQueued = true;
	queueMicrotask(flushHints);
}

/** Deliver a pending hints change now. Safe whenever Svelte isn't mid-update. */
export function flushHints() {
	if (!notifyQueued) return;
	notifyQueued = false;
	hintsChanged?.();
}

/**
 * Shortcuts that apply right now: the focused element's `help` first, then its ancestors',
 * then those registered with useKeys(). Reactive: reading it in a component tracks focus.
 */
export function activeHints(): KeyHint[] {
	subscribeHints();
	const out: KeyHint[] = [];
	const seen = new Set<string>();
	const add = (hints: unknown) => {
		if (!Array.isArray(hints)) return;
		for (const h of hints as KeyHint[]) {
			if (seen.has(h.key)) continue;
			seen.add(h.key);
			out.push(h);
		}
	};
	for (let n: TElement | null = focused; n; n = n.parent as TElement | null) {
		if (n.kind === 'element') add(n.attrs.get('help'));
	}
	for (const hints of globalHints.values()) add(hints);
	return out;
}
