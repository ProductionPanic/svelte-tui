import { expect, test } from 'bun:test';
import { parseKeys } from '../src/internal/input';

const names = (s: string) => parseKeys(s).map((k) => (k.ctrl ? 'C-' : '') + (k.meta ? 'M-' : '') + k.key);

test('parses arrows, modifiers and plain text', () => {
	expect(names('\x1b[A\x1b[1;5Cab')).toEqual(['ArrowUp', 'C-ArrowRight', 'a', 'b']);
	expect(names('\x1bb\x03')).toEqual(['M-b', 'C-c']);
});

test('Escape followed by another sequence in the same chunk', () => {
	expect(names('\x1b\x1b[D')).toEqual(['Escape', 'ArrowLeft']);
	expect(names('\x1b')).toEqual(['Escape']);
});
