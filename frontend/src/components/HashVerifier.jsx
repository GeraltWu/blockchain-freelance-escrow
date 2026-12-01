import { Alert, Button, Stack, Text, Textarea } from '@mantine/core'
import { keccak256, toUtf8Bytes } from 'ethers'
import { useState } from 'react'

export function HashVerifier({ hash }) {
  const [opened, setOpened] = useState(false)
  const [body, setBody] = useState('')
  const matches = body ? keccak256(toUtf8Bytes(body)).toLowerCase() === hash.toLowerCase() : null

  return (
    <Stack gap="xs">
      <Button size="xs" variant="subtle" w="fit-content" onClick={() => { setOpened((value) => !value); setBody('') }}>
        {opened ? 'Close verifier' : 'Verify shared text'}
      </Button>
      {opened && (
        <>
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
        </>
      )}
    </Stack>
  )
}
