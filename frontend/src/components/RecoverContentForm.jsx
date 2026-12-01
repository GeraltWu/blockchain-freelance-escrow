import { Alert, Button, Stack, Text, Textarea, TextInput } from '@mantine/core'
import { useState } from 'react'
import { savePrivateContent } from '../api/privateContent.js'

export function RecoverContentForm({ projectId, milestoneIndex, caseId, kind, signer, address, onSaved }) {
  const [opened, setOpened] = useState(false)
  const [txHash, setTxHash] = useState('')
  const [body, setBody] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)

  async function submit() {
    if (!signer || !address || pending) return
    setPending(true)
    setError(null)
    setSaved(false)
    try {
      const record = await savePrivateContent({
        projectId: Number(projectId), milestoneIndex: Number(milestoneIndex),
        caseId: caseId == null ? undefined : Number(caseId), kind,
        body, txHash: txHash.trim(),
      }, signer, address)
      setSaved(true)
      await onSaved?.(record)
    } catch (failure) {
      setError(failure?.response?.data?.error?.message || failure?.shortMessage || failure?.message || 'Could not save text')
    } finally {
      setPending(false)
    }
  }

  return (
    <Stack gap="xs">
      <Button size="xs" variant="subtle" w="fit-content" onClick={() => setOpened((value) => !value)}>
        {opened ? 'Close text recovery' : 'Save text from a past transaction'}
      </Button>
      {opened && <>
        <Text size="xs" c="dimmed">Use the original text and the successful Sepolia transaction hash. This does not send another contract transaction.</Text>
        <TextInput label="Transaction hash" placeholder="0x…" value={txHash} onChange={(event) => setTxHash(event.currentTarget.value)} />
        <Textarea label="Exact original text" description="Spaces and line breaks must match the on-chain hash." minRows={3} maxLength={1000} value={body} onChange={(event) => setBody(event.currentTarget.value)} />
        <Button size="sm" w="fit-content" loading={pending} disabled={!/^0x[0-9a-fA-F]{64}$/.test(txHash.trim()) || !body || !signer} onClick={submit}>Verify and save text</Button>
        {error && <Alert color="red">{error}</Alert>}
        {saved && <Alert color="green">Original text saved for the project participants.</Alert>}
      </>}
    </Stack>
  )
}
