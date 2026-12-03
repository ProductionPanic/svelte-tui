<script lang="ts">
	import { editKey, graphemes } from '../internal/edit';
	import { mergeHints, type KeyEvent, type KeyHint } from '../internal/input';
	import type { LayoutProps, StyleProps } from '../types';

	type Props = LayoutProps & StyleProps & {
		value?: string;
		placeholder?: string;
		/** Draw every character as this one, e.g. '•' for passwords. */
		mask?: string;
		onsubmit?: (value: string) => void;
		onfocus?: () => void;
		onblur?: () => void;
		/** Takes focus when it appears, e.g. for a prompt. When it goes away, focus returns. */
		autofocus?: boolean;
		help?: KeyHint[];
	};

	let { value = $bindable(''), placeholder = '', mask, onsubmit, onfocus, onblur, help, ...rest }: Props = $props();

	let hints = $derived(mergeHints(onsubmit ? [{ key: 'enter', label: 'submit' }] : [], help));

	let cursor = $state(graphemes(value).length);
	let focused = $state(false);
	// The value can change from outside (e.g. cleared after submit), so clamp the cursor.
	let pos = $derived(Math.min(cursor, graphemes(value).length));

	function onkeydown(e: KeyEvent) {
		if (e.key === 'Enter') {
			e.stopPropagation();
			onsubmit?.(value);
			return;
		}
		const next = editKey({ value, cursor: pos }, e);
		if (!next) return; // Tab, Escape, ↑/↓… bubble up to the rest of the app
		// Keys we handle stop here, so typing 'q' doesn't trigger the app's quit shortcut.
		e.stopPropagation();
		value = next.value;
		cursor = next.cursor;
	}
</script>

<tuitextbox
	focusable
	content={value}
	cursor={pos}
	{placeholder}
	{mask}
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
></tuitextbox>
