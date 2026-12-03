<script lang="ts" module>
	export const spinners = {
		dots: { interval: 80, frames: ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'] },
		line: { interval: 130, frames: ['-', '\\', '|', '/'] },
		arc: { interval: 100, frames: ['◜', '◠', '◝', '◞', '◡', '◟'] },
		bounce: { interval: 120, frames: ['⠁', '⠂', '⠄', '⠂'] },
		pulse: { interval: 150, frames: ['█', '▓', '▒', '░', '▒', '▓'] },
		clock: { interval: 120, frames: ['🕐', '🕑', '🕒', '🕓', '🕔', '🕕', '🕖', '🕗', '🕘', '🕙', '🕚', '🕛'] }
	} as const;
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import Text from './Text.svelte';
	import type { StyleProps } from '../types';

	type Props = StyleProps & {
		type?: keyof typeof spinners;
		/** Text after the spinner. Or pass children. */
		label?: string;
		children?: Snippet;
	};

	let { type = 'dots', label, children, color = 'cyan', ...style }: Props = $props();

	let frame = $state(0);
	let spinner = $derived(spinners[type]);

	$effect(() => {
		const { interval, frames } = spinner;
		const t = setInterval(() => (frame = (frame + 1) % frames.length), interval);
		return () => clearInterval(t);
	});
</script>

<Text wrap="none">
	<Text {color} {...style}>{spinner.frames[frame % spinner.frames.length]}</Text>
	{#if label}{label}{/if}{@render children?.()}
</Text>
