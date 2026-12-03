// Render an app without a terminal, e.g. in `bun test`:
//
//   const app = render(App, { width: 40, height: 10 });
//   app.press('ArrowDown');
//   app.type('hello');
//   expect(app.frame()).toContain('hello');
//   app.unmount();

import { flushSync, mount, unmount, type Component } from 'svelte';
import renderer from './renderer';
import { ensureFocus, flushHints, initInput, parseKeys, pressKey, type Key } from './internal/input';
import { emitLayout, gridToString, renderTree, type LayoutReport } from './internal/layout';
import { TElement } from './internal/nodes';
import { setRenderFn } from './internal/schedule';

export type RenderOptions<Props> = { width?: number; height?: number; props?: Props };

export type RenderResult = {
	/** The screen as plain text: one line per row, trailing spaces trimmed. */
	frame(): string;
	/**
	 * Press keys by name: 'a', 'Enter', 'ArrowDown', 'Tab', 'Escape', 'Backspace'…
	 * Prefix modifiers with '+': 'ctrl+c', 'shift+Tab', 'alt+b'.
	 */
	press(...keys: string[]): void;
	/** Type text, one key per character. */
	type(text: string): void;
	/** Feed raw terminal input, e.g. '\x1b[B' for ↓. */
	input(data: string): void;
	/** Whether the app called exit(). */
	readonly exited: boolean;
	unmount(): void;
};

export function render<Props extends Record<string, any>>(
	App: Component<Props>,
	{ width = 80, height = 24, props }: RenderOptions<Props> = {}
): RenderResult {
	const root = new TElement('root');
	let exited = false;
	const layoutCache = new WeakMap<TElement, string>();

	initInput(root, () => {
		exited = true;
	});
	setRenderFn(() => {}); // frames are drawn on demand by frame()

	const instance = mount(App as any, { target: root as any, props, renderer } as any);

	/** Lay out until onlayout handlers stop changing state, like the screen does over a few frames. */
	function settle() {
		let reports: LayoutReport[] = [];
		for (let i = 0; i < 10; i++) {
			flushSync();
			ensureFocus();
			flushHints();
			flushSync();
			const result = renderTree(root, width, height);
			reports = result.reports;
			if (!emitLayout(reports, layoutCache)) return result.grid;
		}
		return renderTree(root, width, height).grid;
	}

	settle();

	const send = (k: Key) => {
		pressKey(k);
		settle();
	};

	return {
		frame: () => gridToString(settle()),
		press(...keys) {
			for (const name of keys) send(keyFromName(name));
		},
		type(text) {
			for (const ch of text) send({ key: ch, ctrl: false, meta: false, shift: ch !== ch.toLowerCase() });
		},
		input(data) {
			for (const k of parseKeys(data)) send(k);
		},
		get exited() {
			return exited;
		},
		unmount: () => unmount(instance)
	};
}

function keyFromName(name: string): Key {
	const parts = name.split('+');
	const key = parts.pop()!;
	const mods = new Set(parts.map((p) => p.toLowerCase()));
	return {
		key: key.length === 1 || /^[A-Z]/.test(key) ? key : key.charAt(0).toUpperCase() + key.slice(1),
		ctrl: mods.has('ctrl'),
		meta: mods.has('alt') || mods.has('meta'),
		shift: mods.has('shift')
	};
}
