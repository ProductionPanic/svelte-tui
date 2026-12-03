<script lang="ts">
	import { Box, Text } from 'svelte-tui';
</script>

<Box border="round" title="Panel" paddingX={1}>
	<Box direction="row" justify="between">
		<Text bold>left</Text>
		<Text>right</Text>
	</Box>
	<Text>A sentence that is long enough to wrap onto a second line.</Text>
</Box>
