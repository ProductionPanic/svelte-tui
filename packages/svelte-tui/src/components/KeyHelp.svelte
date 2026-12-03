<script lang="ts">
	import Text from './Text.svelte';
	import { activeHints, type KeyHint } from '../internal/input';
	import type { Color, LayoutProps } from '../types';

	type Props = LayoutProps & {
		/** Extra hints, shown after the ones from the focused element. */
		extra?: KeyHint[];
		keyColor?: Color;
		separator?: string;
	};

	let { extra = [], keyColor = 'cyan', separator = ' · ', ...layout }: Props = $props();

	// activeHints() is reactive: this updates whenever focus moves or hints change.
	let hints = $derived.by(() => {
		const seen = new Set<string>();
		return [...activeHints(), ...extra].filter((h) => !seen.has(h.key) && seen.add(h.key));
	});
</script>

<Text wrap="none" {...layout}>
	{#each hints as hint, i}<Text color={keyColor}>{hint.key}</Text>{' '}<Text dim>{hint.label}</Text>{#if i < hints.length - 1}<Text dim>{separator}</Text>{/if}{/each}
</Text>
