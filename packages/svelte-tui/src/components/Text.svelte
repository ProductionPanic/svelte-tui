<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { TextProps } from '../types';

	// Nest <Text> inside <Text> for differently styled spans on one line.
	let { children, ...props }: TextProps & { children?: Snippet } = $props();
</script>

<tuitext {...props}>{@render children?.()}</tuitext>
