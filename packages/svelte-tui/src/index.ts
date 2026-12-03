import { mount, unmount, type Component } from 'svelte';
import renderer from './renderer';
import { initInput, resumeInput, startInput, stopInput, ensureFocus } from './internal/input';
import { TElement } from './internal/nodes';
import { setRenderFn, scheduleRender } from './internal/schedule';
import { Screen } from './internal/screen';

export { useKeys, focus, activeHints, type KeyEvent, type KeyHint } from './internal/input';
export type { LayoutInfo } from './internal/layout';
export type * from './types';

export { default as Box } from './components/Box.svelte';
export { default as Text } from './components/Text.svelte';
export { default as TextInput } from './components/TextInput.svelte';
export { default as TextArea } from './components/TextArea.svelte';
export { default as List } from './components/List.svelte';
export { default as Table, type Column } from './components/Table.svelte';
export { default as Viewport } from './components/Viewport.svelte';
export { default as Spinner } from './components/Spinner.svelte';
export { default as ProgressBar } from './components/ProgressBar.svelte';
export { default as KeyHelp } from './components/KeyHelp.svelte';

let cleanup: (() => void) | null = null;
let activeScreen: Screen | null = null;

/** Mount a Svelte component full-screen in the terminal. */
export function run<Props extends Record<string, any>>(App: Component<Props>, props?: Props) {
	const root = new TElement('root');
	const screen = new Screen(root);
	activeScreen = screen;

	let instance: Record<string, any> | null = null;
	cleanup = () => {
		cleanup = null;
		if (instance) unmount(instance);
		stopInput();
		screen.stop();
	};

	screen.start();
	setRenderFn(() => {
		screen.render();
		ensureFocus();
	});
	startInput(root, () => exit(0));
	process.stdout.on('resize', () => screen.render(true));
	process.on('exit', () => cleanup?.());
	for (const sig of ['SIGTERM', 'SIGHUP'] as const) process.on(sig, () => exit(0));
	process.on('uncaughtException', (err) => {
		cleanup?.();
		console.error(err);
		process.exit(1);
	});

	// mount's public types expect a DOM target; with a custom renderer it's our own element.
	instance = mount(App as any, { target: root as any, props, renderer } as any);
	scheduleRender();
}

/**
 * Run another program in the terminal, e.g. an editor, pager or shell, and wait for it to exit.
 * The app gets out of the way while it runs and repaints afterwards. Resolves with its exit code.
 */
export async function exec(cmd: string[], options: { cwd?: string; env?: Record<string, string | undefined> } = {}) {
	const screen = activeScreen;
	screen?.suspend();
	stopInput();
	try {
		const proc = Bun.spawn(cmd, { ...options, stdio: ['inherit', 'inherit', 'inherit'] });
		return await proc.exited;
	} finally {
		resumeInput();
		screen?.resume();
	}
}

/** Restore the terminal and quit. */
export function exit(code = 0): never {
	cleanup?.();
	process.exit(code);
}

