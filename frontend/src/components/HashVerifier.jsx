import { Alert, Button, Modal, Stack, Text, Textarea } from '@mantine/core'
import { IconShieldCheck } from '@tabler/icons-react'
import { keccak256, toUtf8Bytes } from 'ethers'
import { useState } from 'react'

export function HashVerifier({ hash, originalText, label = 'shared text' }) {
  const [opened, setOpened] = useState(false)
  const [body, setBody] = useState('')
  const matches = body ? keccak256(toUtf8Bytes(body)).toLowerCase() === hash.toLowerCase() : null

  return (
    <>
      <Button size="xs" variant="default" leftSection={<IconShieldCheck size={14} />} aria-label={`Verify ${label.toLowerCase()}`} onClick={() => { setOpened(true); setBody(originalText || '') }}>
        Verify
      </Button>
      <Modal opened={opened} onClose={() => setOpened(false)} title={`Verify ${label.toLowerCase()}`} centered>
        <Stack gap="sm">
          <Textarea
            label="Original text"
            description="Paste the exact text, including spaces and line breaks. It stays in this browser."
            value={body}
            onChange={(event) => setBody(event.currentTarget.value)}
            minRows={3}
            maxLength={1000}
          />
          {matches != null && <Alert color={matches ? 'green' : 'red'} title={matches ? 'Hash matches' : 'Hash does not match'}>
            <Text size="sm">{matches ? 'This text matches the on-chain hash.' : 'Check every character, space, and line break with the sender.'}</Text>
          </Alert>}
        </Stack>
      </Modal>
    </>
  )
}
