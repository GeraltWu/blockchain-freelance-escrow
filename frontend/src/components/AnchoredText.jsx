import { Group, Spoiler, Stack, Text } from '@mantine/core'
import { HashText } from './HashText.jsx'
import { HashVerifier } from './HashVerifier.jsx'
import { formatDateTime } from '../utils/format.js'

export function AnchoredText({ label, hash, record, timestamp, locked = false }) {
  return (
    <Stack gap={4} className="content-section">
      <Text size="xs" fw={600}>{label}</Text>
      {record ? <Spoiler maxHeight={84} showLabel="Read full statement" hideLabel="Show less"><Text size="sm" className="original-text">{record.body}</Text></Spoiler> : <Text size="xs" c="dimmed">{locked ? 'Unlock private text to read the original statement.' : 'Original text is not available here yet. Refresh to check for saved text.'}</Text>}
      {timestamp && <Text size="xs" c="dimmed">{formatDateTime(timestamp)}</Text>}
      <Group gap={4} wrap="nowrap">
        <HashText value={hash} label={`${label.toLowerCase()} hash`} />
        <HashVerifier key={hash + ':' + (record?.id ?? 'locked')} hash={hash} originalText={record?.body} label={label} />
      </Group>
    </Stack>
  )
}
