<script lang="ts">
	import { Box, KeyHelp, List, Text } from 'svelte-tui';

	const items = Array.from({ length: 50 }, (_, i) => `item ${i + 1}`);
	let picked = $state('nothing');
</script>

<Box>
	<List grow={1} {items} onselect={(item) => (picked = item)} help={[{ key: 'enter', label: 'pick' }]} />
	<Text>picked: {picked}</Text>
	<KeyHelp />
</Box>
