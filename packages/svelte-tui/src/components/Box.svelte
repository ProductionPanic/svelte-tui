<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { BoxProps } from '../types';

	let { children, ...props }: BoxProps & { children?: Snippet } = $props();
</script>

<tuibox {...props}>{@render children?.()}</tuibox>
