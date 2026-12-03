<script lang="ts">
	import { Box, Text } from 'svelte-tui';
</script>

<Box>
	<Box height={3} overflow="hidden">
		{#each { length: 10 }, i}<Text>row {i + 1}</Text>{/each}
	</Box>
	<Text>after</Text>
</Box>
