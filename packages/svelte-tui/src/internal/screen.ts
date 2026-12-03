// Owns the terminal: alternate screen, cursor, and writing only the cells
// that changed since the previous frame.

import { emitLayout, renderTree, type Grid } from './layout';
import type { TElement } from './nodes';

const ESC = '\x1b[';
const out = process.stdout;

export class Screen {
	private prev: Grid | null = null;
	private lastLayout = new WeakMap<TElement, string>();
	private active = false;

	constructor(private root: TElement) {}

	start() {
		this.active = true;
		out.write(`${ESC}?1049h${ESC}?25l${ESC}2J`); // alt screen, hide cursor, clear
	}

	stop() {
		if (!this.active) return;
		this.active = false;
		out.write(`${ESC}0m${ESC}?25h${ESC}?1049l`);
	}

	/** Paint a frame. `full` forgets the previous frame, e.g. after a resize. */
	render(full = false) {
		if (!this.active) return;
		const width = out.columns || 80;
		const height = out.rows || 24;
		const { grid, reports } = renderTree(this.root, width, height);

		const prev = full || this.prev?.width !== width || this.prev?.height !== height ? null : this.prev;
		let buf = prev ? '' : `${ESC}0m${ESC}2J`;

		for (let y = 0; y < height; y++) {
			const row = grid.cells[y]!;
			const old = prev?.cells[y];
			let first = 0;
			let last = width - 1;
			if (old) {
				while (first < width && same(row[first]!, old[first]!)) first++;
				if (first === width) continue; // row unchanged
				while (last > first && same(row[last]!, old[last]!)) last--;
				while (first > 0 && row[first]!.width === 0) first--; // start on a glyph, not its tail
			}

			buf += `${ESC}${y + 1};${first + 1}H`;
			let key: string | null = null;
			for (let x = first; x <= last; x++) {
				const cell = row[x]!;
				if (cell.width === 0) continue;
				if (cell.key !== key) {
					key = cell.key;
					buf += `${ESC}0m` + (key ? `${ESC}${key}m` : '');
				}
				buf += cell.ch;
				x += cell.width - 1;
			}
			buf += `${ESC}0m`;
		}

		this.prev = grid;
		// Synchronized output: the terminal shows the frame all at once (no tearing).
		if (buf) out.write(`${ESC}?2026h${buf}${ESC}?2026l`);

		// If an onlayout handler updates state, that schedules the next frame like any other change.
		emitLayout(reports, this.lastLayout);
	}

	/** Give the terminal to another program: leave the alternate screen and show the cursor. */
	suspend() {
		if (!this.active) return;
		this.active = false;
		out.write(`${ESC}0m${ESC}?25h${ESC}?1049l`);
	}

	resume() {
		this.start();
		this.render(true);
	}
}

function same(a: { ch: string; key: string }, b: { ch: string; key: string }) {
	return a.ch === b.ch && a.key === b.key;
}
