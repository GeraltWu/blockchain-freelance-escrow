import { ActionIcon, Group, Modal, Stack, Text, Textarea } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconCheck, IconCopy } from '@tabler/icons-react'
import { useState } from 'react'
import { Mono } from './Mono.jsx'
import { shortenAddress } from '../utils/format.js'

export function HashText({ value, label = 'hash' }) {
  const [copiedValue, setCopiedValue] = useState(null)
  const [showFull, setShowFull] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedValue(value)
      notifications.show({ message: `Full ${label} copied`, color: 'green' })
    } catch {
      setShowFull(true)
    }
  }

  return (
    <>
      <Group gap={2} wrap="nowrap" style={{ minWidth: 0, flex: 1 }}>
        <Mono size="xs" c="dimmed" title={value} className="hash-text">{shortenAddress(value, 10, 8)}</Mono>
        <ActionIcon variant="subtle" color="gray" size={32} aria-label={`Copy full ${label}`} title={`Copy full ${label}`} onClick={copy}>
          {copiedValue === value ? <IconCheck size={14} /> : <IconCopy size={14} />}
        </ActionIcon>
      </Group>
      <Modal opened={showFull} onClose={() => setShowFull(false)} title={`Copy ${label}`} centered>
        <Stack gap="xs">
          <Text size="sm">Automatic copying is unavailable. Select and copy the full value below.</Text>
          <Textarea aria-label={`Full ${label}`} value={value} readOnly autosize onFocus={(event) => event.currentTarget.select()} />
        </Stack>
      </Modal>
    </>
  )
}
