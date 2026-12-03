// Single-line text editing as pure functions. The cursor counts graphemes,
// so an emoji or an accented letter is one step, like in any other editor.

export type EditState = { value: string; cursor: number };
type Key = { key: string; ctrl: boolean; meta: boolean };

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function graphemes(s: string): string[] {
	return Array.from(segmenter.segment(s), (x) => x.segment);
}

export function isPrintable(k: Key): boolean {
	return !k.ctrl && !k.meta && graphemes(k.key).length === 1 && k.key >= ' ';
}

const space = (ch: string | undefined) => ch === ' ' || ch === '\n';

/** Start of the word before `pos`: skip whitespace, then non-whitespace. */
function wordLeft(g: string[], pos: number): number {
	while (pos > 0 && space(g[pos - 1])) pos--;
	while (pos > 0 && !space(g[pos - 1])) pos--;
	return pos;
}

/** End of the word after `pos`. */
function wordRight(g: string[], pos: number): number {
	while (pos < g.length && space(g[pos])) pos++;
	while (pos < g.length && !space(g[pos])) pos++;
	return pos;
}

/** Apply a key press; returns the new state, or null when the key isn't an editing key. */
export function editKey(state: EditState, k: Key): EditState | null {
	const g = graphemes(state.value);
	const cursor = Math.max(0, Math.min(state.cursor, g.length));
	const result = (chars: string[], pos: number): EditState => ({ value: chars.join(''), cursor: pos });
	const cut = (from: number, to: number, pos: number) => result([...g.slice(0, from), ...g.slice(to)], pos);

	if (isPrintable(k)) {
		return result([...g.slice(0, cursor), k.key, ...g.slice(cursor)], cursor + 1);
	}

	const word = k.meta || k.ctrl;
	switch (k.key) {
		case 'ArrowLeft':
			return result(g, word ? wordLeft(g, cursor) : Math.max(0, cursor - 1));
		case 'ArrowRight':
			return result(g, word ? wordRight(g, cursor) : Math.min(g.length, cursor + 1));
		case 'Home':
			return result(g, 0);
		case 'End':
			return result(g, g.length);
		case 'Backspace': {
			const from = word ? wordLeft(g, cursor) : Math.max(0, cursor - 1);
			return cut(from, cursor, from);
		}
		case 'Delete':
			return cut(cursor, word ? wordRight(g, cursor) : cursor + 1, cursor);
	}

	// Emacs/readline-style shortcuts, as in most shells.
	if (k.ctrl) {
		switch (k.key) {
			case 'a': return result(g, 0);
			case 'e': return result(g, g.length);
			case 'b': return result(g, Math.max(0, cursor - 1));
			case 'f': return result(g, Math.min(g.length, cursor + 1));
			case 'd': return cut(cursor, cursor + 1, cursor);
			case 'h': return cut(Math.max(0, cursor - 1), cursor, Math.max(0, cursor - 1));
			case 'w': return cut(wordLeft(g, cursor), cursor, wordLeft(g, cursor));
			case 'u': return cut(0, cursor, 0);
			case 'k': return cut(cursor, g.length, cursor);
		}
	}
	// Option+←/→ in macOS terminals arrives as Esc-b / Esc-f.
	if (k.meta) {
		if (k.key === 'b') return result(g, wordLeft(g, cursor));
		if (k.key === 'f') return result(g, wordRight(g, cursor));
		if (k.key === 'd') return cut(cursor, wordRight(g, cursor), cursor);
	}
	return null;
}

// ---------------------------------------------------------------- multi-line

/**
 * Multi-line state. `cursor` is a grapheme offset into the whole value; `goal` is the
 * column to aim for when moving up/down, so passing a short line doesn't lose your place.
 */
export type AreaState = { value: string; cursor: number; goal?: number };

function lineStart(g: string[], pos: number) {
	while (pos > 0 && g[pos - 1] !== '\n') pos--;
	return pos;
}

function lineEnd(g: string[], pos: number) {
	while (pos < g.length && g[pos] !== '\n') pos++;
	return pos;
}

/** Line and column (both 0-based, in graphemes) of a cursor offset. */
export function lineCol(value: string, cursor: number): { line: number; col: number } {
	const g = graphemes(value);
	let line = 0;
	let start = 0;
	for (let i = 0; i < Math.min(cursor, g.length); i++) {
		if (g[i] === '\n') {
			line++;
			start = i + 1;
		}
	}
	return { line, col: Math.min(cursor, g.length) - start };
}

/** Apply a key press to a multi-line value; returns null when the key isn't an editing key. */
export function editArea(state: AreaState, k: Key): AreaState | null {
	const g = graphemes(state.value);
	const cursor = Math.max(0, Math.min(state.cursor, g.length));
	const start = lineStart(g, cursor);
	const end = lineEnd(g, cursor);
	const col = cursor - start;
	const move = (pos: number, goal?: number): AreaState => ({ value: state.value, cursor: pos, goal });
	const cut = (from: number, to: number): AreaState => ({
		value: [...g.slice(0, from), ...g.slice(to)].join(''),
		cursor: from
	});

	if (!k.ctrl && !k.meta) {
		switch (k.key) {
			case 'Enter':
				return { value: [...g.slice(0, cursor), '\n', ...g.slice(cursor)].join(''), cursor: cursor + 1 };
			case 'ArrowUp': {
				if (start === 0) return move(0);
				const goal = state.goal ?? col;
				const prev = lineStart(g, start - 1);
				return move(prev + Math.min(goal, start - 1 - prev), goal);
			}
			case 'ArrowDown': {
				if (end === g.length) return move(g.length);
				const goal = state.goal ?? col;
				const next = end + 1;
				return move(next + Math.min(goal, lineEnd(g, next) - next), goal);
			}
			case 'Home':
				return move(start);
			case 'End':
				return move(end);
		}
	}
	if (k.ctrl) {
		switch (k.key) {
			case 'a': return move(start);
			case 'e': return move(end);
			// At the end of a line, Ctrl+K joins the next line, like in Emacs.
			case 'k': return cut(cursor, cursor === end ? Math.min(g.length, end + 1) : end);
			case 'u': return cut(start, cursor);
		}
	}
	const next = editKey({ value: state.value, cursor }, k);
	return next && { ...next, goal: undefined };
}
