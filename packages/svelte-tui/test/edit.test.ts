import { describe, expect, test } from 'bun:test';
import { editArea, editKey, lineCol, type AreaState, type EditState } from '../src/internal/edit';
import { parseKeys } from '../src/internal/input';

/** Feed raw terminal input through the real key parser and the editor. */
function type(state: EditState, input: string): EditState {
	for (const k of parseKeys(input)) state = editKey(state, k) ?? state;
	return state;
}

const at = (value: string, cursor = [...value].length): EditState => ({ value, cursor });

describe('editKey', () => {
	test('inserts at the cursor', () => {
		expect(type(at('helo', 3), 'l')).toEqual({ value: 'hello', cursor: 4 });
	});

	test('handles pasted text and emoji as single steps', () => {
		const s = type(at(''), 'hi 👋🏽!');
		expect(s).toEqual({ value: 'hi 👋🏽!', cursor: 5 });
		expect(type(s, '\x1b[D\x7f')).toEqual({ value: 'hi !', cursor: 3 }); // ← then backspace removes the whole emoji
	});

	test('moves and deletes by word', () => {
		const s = at('one two three');
		expect(type(s, '\x1bb')).toEqual({ value: 'one two three', cursor: 8 }); // option+←
		expect(type(s, '\x17')).toEqual({ value: 'one two ', cursor: 8 }); // ctrl+w
		expect(type(at('one two three', 0), '\x1b[1;3C')).toEqual({ value: 'one two three', cursor: 3 }); // alt+→
	});

	test('readline shortcuts', () => {
		expect(type(at('hello world', 5), '\x0b')).toEqual({ value: 'hello', cursor: 5 }); // ctrl+k
		expect(type(at('hello world', 6), '\x15')).toEqual({ value: 'world', cursor: 0 }); // ctrl+u
		expect(type(at('abc', 3), '\x01X')).toEqual({ value: 'Xabc', cursor: 1 }); // ctrl+a, type
	});

	test('clamps a stale cursor and ignores non-editing keys', () => {
		expect(type(at('ab', 10), '\x7f')).toEqual({ value: 'a', cursor: 1 });
		expect(editKey(at('ab'), { key: 'Tab', ctrl: false, meta: false })).toBeNull();
		expect(editKey(at('ab'), { key: 'Enter', ctrl: false, meta: false })).toBeNull();
	});
});

describe('editArea', () => {
	const run = (state: AreaState, input: string) => {
		for (const k of parseKeys(input)) state = editArea(state, k) ?? state;
		return state;
	};

	test('Enter inserts a newline', () => {
		expect(run({ value: 'ab', cursor: 1 }, '\r')).toEqual({ value: 'a\nb', cursor: 2 });
	});

	test('up/down keep the goal column across a short line', () => {
		const value = 'long line\nab\nanother long';
		let s = run({ value, cursor: 7 }, '\x1b[B'); // ↓ from col 7: line "ab" only has 2 columns
		expect(lineCol(value, s.cursor)).toEqual({ line: 1, col: 2 });
		s = run(s, '\x1b[B'); // ↓ again: back to col 7
		expect(lineCol(value, s.cursor)).toEqual({ line: 2, col: 7 });
		s = run(s, 'x'); // typing resets the goal
		expect(s.goal).toBeUndefined();
	});

	test('Home/End and Ctrl+K work per line; Ctrl+K at line end joins lines', () => {
		const value = 'one\ntwo';
		expect(run({ value, cursor: 5 }, '\x1b[H').cursor).toBe(4);
		expect(run({ value, cursor: 1 }, '\x1b[F').cursor).toBe(3);
		expect(run({ value, cursor: 3 }, '\x0b').value).toBe('onetwo');
	});

	test('backspace at the start of a line joins it with the previous one', () => {
		expect(run({ value: 'one\ntwo', cursor: 4 }, '\x7f')).toEqual({ value: 'onetwo', cursor: 3 });
	});
});
