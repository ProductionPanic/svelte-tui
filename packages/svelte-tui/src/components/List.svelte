<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';
	import Box from './Box.svelte';
	import Text from './Text.svelte';
	import { editKey } from '../internal/edit';
	import { mergeHints, type KeyEvent } from '../internal/input';
	import type { BoxProps } from '../types';

	type Props = Omit<BoxProps, 'direction' | 'overflow' | 'scrollTop' | 'scrollLeft' | 'onlayout'> & {
		items: T[];
		/** Index into `items` of the highlighted item. Bindable. */
		selected?: number;
		/** Text for an item: shown by default, and what the filter matches against. Default `String(item)`. */
		label?: (item: T) => string;
		/** Custom row. Rows should be one line tall: the list scrolls by rows. */
		row?: Snippet<[T, { active: boolean; focused: boolean; index: number }]>;
		/** Press `/` to filter by typing. Default true. */
		filterable?: boolean;
		emptyText?: string;
		/** Enter on an item. */
		onselect?: (item: T, index: number) => void;
	};

	let {
		items,
		selected = $bindable(0),
		label = (item: T) => String(item),
		row,
		filterable = true,
		emptyText = 'Nothing here',
		onselect,
		focusable = true,
		onkeydown,
		onfocus,
		onblur,
		help,
		...rest
	}: Props = $props();

	let height = $state(1);
	let offset = $state(0);
	let focused = $state(false);
	let filter = $state('');
	let filtering = $state(false);

	/** Case-insensitive subsequence match, like most fuzzy finders: "lsv" matches "List.svelte". */
	function matches(text: string, query: string) {
		text = text.toLowerCase();
		let i = 0;
		for (const ch of query.toLowerCase()) {
			i = text.indexOf(ch, i);
			if (i === -1) return false;
			i++;
		}
		return true;
	}

	let visible = $derived(
		items.map((item, index) => ({ item, index })).filter((v) => !filter || matches(label(v.item), filter))
	);
	/** Position of the selection within `visible`. */
	let pos = $derived(Math.max(0, visible.findIndex((v) => v.index === selected)));
	/** First visible row: keeps the selection in view, moving as little as possible. */
	let top = $derived.by(() => {
		let t = Math.min(offset, Math.max(0, visible.length - height));
		if (pos < t) t = pos;
		if (pos >= t + height) t = pos - height + 1;
		return Math.max(0, t);
	});
	// Only the rows that fit are rendered, so long lists stay fast.
	let rows = $derived(visible.slice(top, top + height));

	let hints = $derived(
		filtering
			? [{ key: 'enter', label: 'keep filter' }, { key: 'esc', label: 'clear filter' }]
			: mergeHints(
					[
						{ key: '↑/↓', label: 'move' },
						...(onselect ? [{ key: 'enter', label: 'select' }] : []),
						...(filterable ? [{ key: '/', label: 'filter' }] : []),
						...(filter ? [{ key: 'esc', label: 'clear filter' }] : [])
					],
					help
				)
	);

	function moveTo(p: number) {
		const v = visible[Math.max(0, Math.min(visible.length - 1, p))];
		if (!v) return;
		selected = v.index;
		offset = top;
	}

	function keys(e: KeyEvent) {
		if (filtering) {
			// Enter and Escape only end filtering; they must not also select or bubble up.
			if (e.key === 'Escape') {
				filtering = false;
				filter = '';
				return e.stopPropagation();
			} else if (e.key === 'Enter') {
				filtering = false;
				return e.stopPropagation();
			} else if (!['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(e.key)) {
				const next = editKey({ value: filter, cursor: Infinity }, e);
				if (!next) return onkeydown?.(e);
				filter = next.value;
				moveTo(0);
				return e.stopPropagation();
			}
		}

		switch (e.key) {
			case 'ArrowUp': case 'k': moveTo(pos - 1); break;
			case 'ArrowDown': case 'j': moveTo(pos + 1); break;
			case 'PageUp': moveTo(pos - height); break;
			case 'PageDown': moveTo(pos + height); break;
			case 'Home': case 'g': moveTo(0); break;
			case 'End': case 'G': moveTo(visible.length - 1); break;
			case 'Enter': {
				const v = visible[pos];
				if (v) onselect?.(v.item, v.index);
				break;
			}
			case '/':
				if (!filterable) return onkeydown?.(e);
				filtering = true;
				break;
			case 'Escape':
				if (!filter) return onkeydown?.(e);
				filter = '';
				break;
			default:
				return onkeydown?.(e);
		}
		e.stopPropagation();
	}
</script>

<Box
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
	<Box grow={1} overflow="hidden" onlayout={(l) => (height = Math.max(1, l.innerHeight))}>
		{#each rows as v (v.index)}
			{@const active = v.index === selected}
			{#if row}
				{@render row(v.item, { active, focused, index: v.index })}
			{:else}
				<Text wrap="none" color={active && focused ? 'cyan' : undefined} bold={active}>
					{active ? '›' : ' '} {label(v.item)}
				</Text>
			{/if}
		{:else}
			<Text dim>{emptyText}</Text>
		{/each}
	</Box>
	{#if filtering || filter}
		<Box direction="row" justify="between">
			<Text wrap="none" shrink={1}>
				<Text color="cyan">/</Text>
				{filter}<Text inverse={filtering}>{filtering ? ' ' : ''}</Text>
			</Text>
			<Text dim>{visible.length}/{items.length}</Text>
		</Box>
	{/if}
</Box>
