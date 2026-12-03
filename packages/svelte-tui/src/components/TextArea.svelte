<script lang="ts">
	import { editArea, graphemes } from '../internal/edit';
	import { mergeHints, type KeyEvent, type KeyHint } from '../internal/input';
	import type { LayoutProps, StyleProps } from '../types';

	type Props = LayoutProps &
		StyleProps & {
			value?: string;
			placeholder?: string;
			/** Show line numbers in a gutter. */
			lineNumbers?: boolean;
			/** Ctrl+S. Enter inserts a newline, so submitting needs its own key. */
			onsubmit?: (value: string) => void;
			onfocus?: () => void;
			onblur?: () => void;
			/** Takes focus when it appears. */
			autofocus?: boolean;
			help?: KeyHint[];
		};

	let {
		value = $bindable(''),
		placeholder = '',
		lineNumbers = false,
		onsubmit,
		onfocus,
		onblur,
		help,
		...rest
	}: Props = $props();

	let cursor = $state(graphemes(value).length);
	let goal = $state<number | undefined>(undefined);
	let focused = $state(false);
	let pos = $derived(Math.min(cursor, graphemes(value).length));

	function onkeydown(e: KeyEvent) {
		if (e.ctrl && e.key === 's') {
			e.stopPropagation();
			onsubmit?.(value);
			return;
		}
		const next = editArea({ value, cursor: pos, goal }, e);
		if (!next) return; // Tab, Escape… bubble up
		e.stopPropagation();
		value = next.value;
		cursor = next.cursor;
		goal = next.goal;
	}

	let hints = $derived(mergeHints([...(onsubmit ? [{ key: 'ctrl+s', label: 'save' }] : []), { key: 'tab', label: 'leave' }], help));
</script>

<tuitextarea
	focusable
	content={value}
	cursor={pos}
	{placeholder}
	{lineNumbers}
	{focused}
	help={hints}
	{...rest}
	{onkeydown}
	onfocus={() => {
		focused = true;
		onfocus?.();
	}}
	onblur={() => {
		focused = false;
		onblur?.();
	}}
></tuitextarea>
