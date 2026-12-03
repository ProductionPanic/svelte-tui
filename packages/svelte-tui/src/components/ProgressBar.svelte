<script lang="ts">
	import Box from './Box.svelte';
	import Text from './Text.svelte';
	import type { Color, LayoutProps } from '../types';

	type Props = LayoutProps & {
		/** Progress from 0 to 1. */
		value: number;
		color?: Color;
		/** Colour of the unfilled part. */
		trackColor?: Color;
		/** Show the percentage after the bar. Default true. */
		percent?: boolean;
	};

	let { value, color = 'cyan', trackColor = 'gray', percent = true, ...layout }: Props = $props();

	let width = $state(0);
	let v = $derived(Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)));

	// Eighth blocks give the bar 8 steps per cell, so it moves smoothly even when narrow.
	const PARTIAL = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉'];
	let bar = $derived.by(() => {
		const eighths = Math.round(v * width * 8);
		const full = Math.floor(eighths / 8);
		const part = PARTIAL[eighths % 8]!;
		const filled = '█'.repeat(full) + part;
		return { filled, rest: '░'.repeat(Math.max(0, width - full - (part ? 1 : 0))) };
	});
</script>

<Box direction="row" gap={1} {...layout}>
	<Box grow={1} onlayout={(l) => (width = l.innerWidth)}>
		<Text wrap="clip"><Text {color}>{bar.filled}</Text><Text color={trackColor} dim>{bar.rest}</Text></Text>
	</Box>
	{#if percent}
		<Text width={4} textAlign="right">{Math.round(v * 100)}%</Text>
	{/if}
</Box>
