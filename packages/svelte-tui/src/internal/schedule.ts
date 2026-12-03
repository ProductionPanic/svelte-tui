// Coalesces tree mutations into one repaint. Svelte flushes its effects in a
// microtask, so painting on setImmediate runs after the whole batch is applied.

let pending = false;
let renderFn: (() => void) | null = null;

export function setRenderFn(fn: () => void) {
	renderFn = fn;
}

export function scheduleRender() {
	if (pending || !renderFn) return;
	pending = true;
	setImmediate(() => {
		pending = false;
		renderFn?.();
	});
}
