<script lang="ts">
	import type { Snippet } from 'svelte';
	import Box from './Box.svelte';
	import Text from './Text.svelte';
	import { mergeHints, type KeyEvent } from '../internal/input';
	import type { BoxProps, Color } from '../types';

	type Props = Omit<BoxProps, 'direction' | 'overflow' | 'scrollTop' | 'scrollLeft' | 'onlayout'> & {
		children?: Snippet;
		/** First visible line. Bindable; clamped to the content. */
		scrollTop?: number;
		/** Show a scrollbar when the content doesn't fit. Default true. */
		scrollbar?: boolean;
		scrollbarColor?: Color;
	};

	let {
		children,
		scrollTop = $bindable(0),
		scrollbar = true,
		scrollbarColor = 'cyan',
		focusable = true,
		onkeydown,
		onfocus,
		onblur,
		help,
		...rest
	}: Props = $props();

	let hints = $derived(mergeHints([{ key: '↑/↓', label: 'scroll' }, { key: 'pgup/pgdn', label: 'page' }], help));

	let inner = $state(0);
	let content = $state(0);
	let focused = $state(false);

	let max = $derived(Math.max(0, content - inner));
	let top = $derived(Math.min(Math.max(0, scrollTop), max));

	let thumbSize = $derived(content > 0 ? Math.max(1, Math.round((inner * inner) / content)) : inner);
	let thumbPos = $derived(max > 0 ? Math.round(((inner - thumbSize) * top) / max) : 0);

	function scrollTo(line: number) {
		scrollTop = Math.max(0, Math.min(max, line));
	}

	function keys(e: KeyEvent) {
		const page = Math.max(1, inner - 1);
		switch (e.key) {
			case 'ArrowUp': case 'k': scrollTo(top - 1); break;
			case 'ArrowDown': case 'j': scrollTo(top + 1); break;
			case 'PageUp': case 'b': scrollTo(top - page); break;
			case 'PageDown': case ' ': scrollTo(top + page); break;
			case 'Home': case 'g': scrollTo(0); break;
			case 'End': case 'G': scrollTo(max); break;
			default: return onkeydown?.(e);
		}
		e.stopPropagation();
	}
</script>

<Box
	direction="row"
	{...rest}
	{focusable}
	help={hints}
	onkeydown={keys}
	onfocus={() => {
		focused = true;
		onfocus?.();
	}}
	onblur={() => {
		focused = false;
		onblur?.();
	}}
>
	<Box
		grow={1}
		overflow="scroll"
		scrollTop={top}
		onlayout={(l) => {
			inner = l.innerHeight;
			content = l.contentHeight;
		}}
	>
		{@render children?.()}
	</Box>
	{#if scrollbar && max > 0}
		<Box width={1} marginLeft={1}>
			{#each { length: inner }, i}
				{#if i >= thumbPos && i < thumbPos + thumbSize}
					<Text color={focused ? scrollbarColor : 'gray'}>┃</Text>
				{:else}
					<Text color="gray" dim>│</Text>
				{/if}
			{/each}
		</Box>
	{/if}
</Box>
