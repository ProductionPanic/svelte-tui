<script lang="ts" module>
	export type Column<T> = {
		title: string;
		/** Cell text for a row. */
		value: (row: T) => string | number;
		/** Fixed width in cells. Without it the column fits its widest cell (up to `maxWidth`). */
		width?: number;
		maxWidth?: number;
		/** Take a share of the leftover width, like flex-grow. */
		grow?: number;
		align?: 'left' | 'right' | 'center';
		color?: Color | ((row: T) => Color | undefined);
	};
</script>

<script lang="ts" generics="T">
	import Box from './Box.svelte';
	import List from './List.svelte';
	import Text from './Text.svelte';
	import { textWidth } from '../internal/text';
	import type { BoxProps, Color } from '../types';

	type Props = Omit<BoxProps, 'direction' | 'overflow' | 'scrollTop' | 'scrollLeft' | 'onlayout'> & {
		columns: Column<T>[];
		rows: T[];
		/** Index into `rows` of the highlighted row. Bindable. */
		selected?: number;
		/** Background of the selected row while the table has focus. */
		highlight?: Color;
		/** Press `/` to filter rows by their cell text. Default true. */
		filterable?: boolean;
		emptyText?: string;
		onselect?: (row: T, index: number) => void;
	};

	let {
		columns,
		rows,
		selected = $bindable(0),
		highlight = 'blue',
		filterable = true,
		emptyText = 'No rows',
		onselect,
		onfocus,
		onblur,
		onkeydown,
		help,
		focusable,
		autofocus,
		...rest
	}: Props = $props();

	let focused = $state(false);
	const GAP = 2;

	// Columns without a fixed width fit their widest cell. Computed once per change to rows.
	let widths = $derived(
		columns.map((c) => {
			if (c.width) return c.width;
			let w = textWidth(c.title);
			for (const r of rows) w = Math.max(w, textWidth(String(c.value(r))));
			return Math.min(w, c.maxWidth ?? 40);
		})
	);

	const cellColor = (c: Column<T>, r: T) => (typeof c.color === 'function' ? c.color(r) : c.color);
</script>

<Box {...rest}>
	<Box direction="row" gap={GAP} paddingX={1}>
		{#each columns as c, i}
			<Text bold wrap="none" width={widths[i]} grow={c.grow ?? 0} shrink={c.grow ? 1 : 0} textAlign={c.align}>
				{c.title}
			</Text>
		{/each}
	</Box>
	<Text dim wrap="clip">{'─'.repeat(500)}</Text>

	<List
		grow={1}
		items={rows}
		bind:selected
		{filterable}
		{emptyText}
		{onselect}
		{onkeydown}
		{help}
		{focusable}
		{autofocus}
		label={(r) => columns.map((c) => c.value(r)).join(' ')}
		onfocus={() => {
			focused = true;
			onfocus?.();
		}}
		onblur={() => {
			focused = false;
			onblur?.();
		}}
	>
		{#snippet row(r, { active })}
			<Box direction="row" gap={GAP} paddingX={1} bg={active && focused ? highlight : undefined} bold={active}>
				{#each columns as c, i}
					<Text
						wrap="none"
						width={widths[i]}
						grow={c.grow ?? 0}
						shrink={c.grow ? 1 : 0}
						textAlign={c.align}
						color={active && focused ? 'white' : cellColor(c, r)}
					>
						{c.value(r)}
					</Text>
				{/each}
			</Box>
		{/snippet}
	</List>
</Box>
