// Text measurement and wrapping, grapheme by grapheme, so emoji and CJK
// (two cells wide) and combining marks (zero extra cells) line up.

import type { Style } from './style';

export type Run = { text: string; style: Style };
export type Glyph = { ch: string; width: number; style: Style };
export type Line = Glyph[];
/** wrap: word-wrap · none: one line per paragraph, cut with '…' · clip: cut without '…' */
export type WrapMode = 'wrap' | 'none' | 'clip';

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function glyphs(runs: Run[]): Glyph[] {
	const out: Glyph[] = [];
	for (const run of runs) {
		for (let { segment } of segmenter.segment(run.text.replaceAll('\t', '  '))) {
			// Control characters (incl. ESC) would be interpreted by the terminal and corrupt
			// the screen, e.g. when showing a log file with colour codes. Draw them as '�'.
			if (segment !== '\n' && /[\x00-\x1f\x7f-\x9f]/.test(segment)) segment = '�';
			const width = segment === '\n' ? 0 : Bun.stringWidth(segment);
			out.push({ ch: segment, width, style: run.style });
		}
	}
	return out;
}

export function lineWidth(line: Line): number {
	let w = 0;
	for (const g of line) w += g.width;
	return w;
}

/** Word-wrap to `width` cells; words longer than a line are broken hard. */
export function wrap(input: Glyph[], width: number, mode: WrapMode = 'wrap'): Line[] {
	const lines: Line[] = [];
	let line: Line = [];
	let w = 0;
	let lastSpace = -1; // index in `line` of the last breakable space

	const push = () => {
		lines.push(line);
		line = [];
		w = 0;
		lastSpace = -1;
	};

	for (const g of input) {
		if (g.ch === '\n') {
			push();
			continue;
		}
		if (mode === 'wrap' && w + g.width > width && line.length > 0) {
			if (g.ch === ' ') {
				push();
				continue; // swallow the space at the break
			}
			if (lastSpace !== -1) {
				const rest = line.slice(lastSpace + 1);
				line = line.slice(0, lastSpace);
				push();
				line = rest;
				w = lineWidth(rest);
			} else {
				push();
			}
		}
		if (g.ch === ' ') lastSpace = line.length;
		line.push(g);
		w += g.width;
	}
	push();

	if (mode !== 'wrap') {
		return lines.map((l) => truncate(l, width, mode === 'none'));
	}
	return lines;
}

function truncate(line: Line, width: number, ellipsis: boolean): Line {
	if (lineWidth(line) <= width) return line;
	const out: Line = [];
	const room = ellipsis ? width - 1 : width;
	let w = 0;
	for (const g of line) {
		if (w + g.width > room) break;
		out.push(g);
		w += g.width;
	}
	if (ellipsis) out.push({ ch: '…', width: 1, style: line.at(-1)?.style ?? {} });
	return out;
}

/** Width of a string in terminal cells. */
export function textWidth(s: string): number {
	return lineWidth(glyphs([{ text: s, style: {} }]));
}
