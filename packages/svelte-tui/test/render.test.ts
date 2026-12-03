import { afterEach, describe, expect, test } from 'bun:test';
import { render, type RenderResult } from 'svelte-tui/testing';
import Form from './fixtures/Form.svelte';
import Overflow from './fixtures/Overflow.svelte';
import Panel from './fixtures/Panel.svelte';
import Picker from './fixtures/Picker.svelte';

let app: RenderResult | undefined;
afterEach(() => app?.unmount());

describe('layout', () => {
	test('borders, titles, row layout and wrapping', () => {
		app = render(Panel, { width: 32, height: 6 });
		expect(app.frame()).toBe(
			[
				'╭─ Panel ──────────────────────╮',
				'│ left                   right │',
				'│ A sentence that is long      │',
				'│ enough to wrap onto a second │',
				'│ line.                        │',
				'╰──────────────────────────────╯'
			].join('\n')
		);
	});

	test("overflow=hidden clips its content and doesn't push siblings", () => {
		app = render(Overflow, { width: 20, height: 5 });
		expect(app.frame().split('\n').slice(0, 4)).toEqual(['row 1', 'row 2', 'row 3', 'after']);
	});
});

describe('List', () => {
	test('scrolls to keep the selection visible', () => {
		app = render(Picker, { width: 30, height: 8 });
		app.press(...Array(10).fill('ArrowDown'));
		const lines = app.frame().split('\n');
		expect(lines).toContain('› item 11');
		expect(lines).not.toContain('  item 1');
	});

	test('filters with / and selects with Enter', () => {
		app = render(Picker, { width: 30, height: 8 });
		app.type('/42');
		expect(app.frame()).toContain('1/50');
		app.press('Enter'); // keeps the filter, picks nothing yet
		expect(app.frame()).toContain('1/50');
		expect(app.frame()).toContain('picked: nothing');
		app.press('Enter');
		expect(app.frame()).toContain('picked: item 42');
		app.press('Escape'); // clears the filter
		expect(app.frame()).not.toContain('1/50');
	});

	test('KeyHelp shows the focused list hints, with overrides, and follows its mode', () => {
		app = render(Picker, { width: 60, height: 8 });
		expect(app.frame()).toContain('↑/↓ move · enter pick · / filter');
		app.type('/');
		expect(app.frame()).toContain('enter keep filter · esc clear filter');
	});
});

describe('text input', () => {
	test("typing goes to the focused field, not to app shortcuts", () => {
		app = render(Form, { width: 40, height: 6 });
		app.type('quinn');
		expect(app.exited).toBe(false);
		app.press('Enter');
		expect(app.frame()).toContain('submitted: quinn');
	});

	test('TextArea edits multiple lines and scrolls within its height', () => {
		app = render(Form, { width: 40, height: 6 });
		app.press('Tab');
		app.type('one');
		app.press('Enter');
		app.type('two');
		app.press('Enter', 'Enter');
		app.type('four');
		const frame = app.frame();
		expect(frame).toContain('lines: 4');
		expect(frame).not.toContain('1 one'); // scrolled: only 3 lines fit
		expect(frame).toContain('4 four');
	});

	test("'q' in the TextArea is text, but Ctrl+C always quits", () => {
		app = render(Form, { width: 40, height: 6 });
		app.press('Tab');
		app.type('q');
		expect(app.exited).toBe(false);
		expect(app.frame()).toContain('1 q');
		app.press('ctrl+c');
		expect(app.exited).toBe(true);
	});
});
