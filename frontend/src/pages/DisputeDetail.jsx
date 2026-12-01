import { Alert, Anchor, Button, Card, Group, Modal, Skeleton, Stack, Text, Textarea, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconArrowLeft, IconCopy, IconExternalLink, IconRefresh } from '@tabler/icons-react'
import { formatEther } from 'ethers'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getProjectById } from '../api/projects.js'
import { getPrivateContent, savePrivateContent } from '../api/privateContent.js'
import { Mono } from '../components/Mono.jsx'
import { HashVerifier } from '../components/HashVerifier.jsx'
import { RecoverContentForm } from '../components/RecoverContentForm.jsx'
import { useWallet } from '../hooks/useWallet.js'
import { getDispute, managerAddress, sendDisputeAction } from '../web3/disputes.js'
import { blockExplorerUrl, switchToSepolia, TARGET_CHAIN_ID } from '../web3/wallet.js'

function HashList({ label, hashes, records }) {
  return (
    <Card withBorder p="sm">
      <Stack gap="xs">
        <Text size="sm" fw={600}>{label} · {hashes.length}/3</Text>
        {hashes.length === 0 ? <Text size="xs" c="dimmed">No evidence hashes submitted.</Text> : hashes.map((hash, index) => (
          <div key={`${hash}-${index}`}><Mono size="xs" style={{ overflowWrap: 'anywhere' }}>{index + 1}. {hash}</Mono>{records?.filter((item) => item.contentHash.toLowerCase() === hash.toLowerCase()).map((item) => <Text key={item.id} size="sm" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{item.body}</Text>)}<HashVerifier hash={hash} /></div>
        ))}
      </Stack>
    </Card>
  )
}

export function DisputeDetail() {
  const { projectId, milestoneIndex } = useParams()
  const { address, chainId, provider, signer } = useWallet()
  const [refreshKey, setRefreshKey] = useState(0)
  const [nowMs, setNowMs] = useState(null)
  const [content, setContent] = useState('')
  const [pendingAction, setPendingAction] = useState(null)
  const [decision, setDecision] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [transactionHash, setTransactionHash] = useState(null)
  const [privateState, setPrivateState] = useState(null)
  const [privateLoading, setPrivateLoading] = useState(false)
  const [privateError, setPrivateError] = useState(null)
  const [contentSave, setContentSave] = useState(null)
  const [result, setResult] = useState({ loading: true, project: null, milestone: null, dispute: null, error: null })

  useEffect(() => {
    const update = () => setNowMs(Date.now())
    update()
    const timer = window.setInterval(update, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!provider || chainId !== TARGET_CHAIN_ID || !managerAddress()) return
    let cancelled = false
    async function load() {
      setResult({ loading: true, project: null, milestone: null, dispute: null, error: null })
      try {
        const project = await getProjectById(projectId)
        const milestone = project.milestones.find((item) => item.index === Number(milestoneIndex))
        if (!milestone) throw new Error('Milestone does not exist')
        const dispute = await getDispute(provider, projectId, milestoneIndex, project.client, project.freelancer)
        if (!cancelled) setResult({ loading: false, project, milestone, dispute, error: null })
      } catch (error) {
        if (!cancelled) setResult({ loading: false, project: null, milestone: null, dispute: null, error })
      }
    }
    load()
    return () => { cancelled = true }
  }, [provider, chainId, projectId, milestoneIndex, refreshKey])

  async function loadPrivateEvidence() {
    if (!signer || !address) return
    setPrivateLoading(true)
    setPrivateError(null)
    try {
      const records = await getPrivateContent(projectId, signer, address)
      setPrivateState({ address: address.toLowerCase(), projectId, records })
    } catch (failure) {
      setPrivateError(failure?.response?.data?.error?.message || failure?.shortMessage || failure?.message || 'Could not load evidence text')
    } finally {
      setPrivateLoading(false)
    }
  }

  async function persistEvidence(pending) {
    setContentSave({ ...pending, status: 'waiting', error: null })
    try {
      const finalReceipt = await signer.provider.waitForTransaction(pending.receipt.hash, 7)
      if (!finalReceipt || finalReceipt.status !== 1) throw new Error('Transaction confirmation was lost')
      const record = await savePrivateContent({
        projectId: Number(projectId), milestoneIndex: Number(milestoneIndex),
        caseId: Number(pending.caseId), kind: 'EVIDENCE', body: pending.body,
        txHash: pending.receipt.hash,
      }, signer, address)
      setContentSave({ ...pending, status: 'saved', error: null })
      setPrivateState((previous) => previous?.projectId === projectId && previous.address === address.toLowerCase()
        ? { ...previous, records: [...previous.records.filter((item) => item.id !== record.id), record] }
        : previous)
      notifications.show({ title: 'Evidence text saved', message: 'Project participants can read the verified original text.', color: 'green' })
    } catch (failure) {
      const message = failure?.response?.data?.error?.message || failure?.shortMessage || failure?.message || 'Could not save evidence text'
      setContentSave({ ...pending, status: 'failed', error: message })
      notifications.show({ title: 'Evidence transaction confirmed; text not saved', message: 'Keep the original text and retry saving it.', color: 'yellow' })
    }
  }

  async function performAction(action) {
    if (!signer || !result.dispute || pendingAction) return
    setDecision(null)
    setPendingAction(action)
    setActionError(null)
    setTransactionHash(null)
    try {
      const receipt = await sendDisputeAction({
        signer, caseId: result.dispute.caseId, action, content,
        onSubmitted: setTransactionHash,
      })
      setTransactionHash(receipt.hash)
      setRefreshKey((key) => key + 1)
      notifications.show({ title: 'Transaction confirmed', message: 'Dispute state was updated on Sepolia.', color: 'green' })
      if (action === 'evidence') {
        setPendingAction(null)
        await persistEvidence({ address: address.toLowerCase(), projectId, caseId: result.dispute.caseId, body: content, receipt })
      }
    } catch (failure) {
      const message = failure?.shortMessage || failure?.reason || failure?.message || 'Transaction failed.'
      setActionError(message)
      if (failure?.code !== 'ACTION_REJECTED' && failure?.code !== 4001) {
        notifications.show({ title: 'Transaction failed', message, color: 'red' })
      }
    } finally {
      setPendingAction(null)
    }
  }

  const { loading, project, milestone, dispute, error } = result
  const user = address?.toLowerCase()
  const isClient = Boolean(project && user === project.client.toLowerCase())
  const isFreelancer = Boolean(project && user === project.freelancer.toLowerCase())
  const isArbitrator = Boolean(project && user === project.arbitrator.toLowerCase())
  const privateRecords = privateState?.projectId === projectId && privateState.address === user ? privateState.records.filter((item) => item.kind === 'EVIDENCE' && item.caseId === Number(dispute?.caseId)) : null
  const currentContentSave = contentSave?.projectId === projectId && contentSave.address === user ? contentSave : null
  const deadlineMs = dispute ? dispute.evidenceDeadline * 1000 : null
  const canEvidence = dispute?.status === 'OPEN' && nowMs != null && nowMs <= deadlineMs && (
    (isClient && dispute.clientHashes.length < 3) || (isFreelancer && dispute.freelancerHashes.length < 3)
  )
  const canResolve = dispute?.status === 'OPEN' && isArbitrator && nowMs != null && (
    nowMs >= deadlineMs || (dispute.clientHashes.length > 0 && dispute.freelancerHashes.length > 0)
  )
  const ready = Boolean(signer && chainId === TARGET_CHAIN_ID && managerAddress() && !pendingAction)

  return (
    <Stack gap="lg" maw={760}>
      <Anchor component={Link} to={`/projects/${projectId}`} size="sm" w="fit-content"><Group gap={4}><IconArrowLeft size={16} />Project #{projectId}</Group></Anchor>
      <div><Title order={1} size="h2">Milestone dispute</Title><Text size="sm" c="dimmed" mt={4}>Milestone {Number(milestoneIndex) + 1} · Case details read directly from Sepolia.</Text></div>
      {!managerAddress() && <Alert color="yellow" title="Dispute contract unavailable">Configure the deployed DisputeManager address to view this case.</Alert>}
      {!provider && <Alert color="blue" title="Connect a wallet">Connect a wallet in the top bar to read this dispute.</Alert>}
      {provider && chainId !== TARGET_CHAIN_ID && <Alert color="yellow" title="Switch to Sepolia"><Button size="sm" variant="light" onClick={() => switchToSepolia().catch((failure) => setActionError(failure?.message || 'Could not switch network'))}>Switch network</Button></Alert>}
      {actionError && <Alert color="red" title="Transaction or network error">{actionError}</Alert>}
      {loading && provider && chainId === TARGET_CHAIN_ID ? <Stack gap="sm"><Skeleton height={120} /><Skeleton height={120} /></Stack> : null}
      {error && <Alert color="red" title="Could not load dispute"><Stack align="flex-start" gap="xs"><Text size="sm">{error.response?.data?.error?.message || error.message}</Text><Button size="xs" variant="light" leftSection={<IconRefresh size={14} />} onClick={() => setRefreshKey((key) => key + 1)}>Retry</Button></Stack></Alert>}
      {!loading && !error && !dispute && project && <Alert color="blue" title="No case found">The chain does not have a dispute case for this milestone yet.</Alert>}
      {provider && chainId === TARGET_CHAIN_ID && project && milestone && dispute && (
        <>
          <Card withBorder p="md"><Stack gap="sm">
            <Group justify="space-between" align="flex-start"><div><Text size="xs" c="dimmed">Case #{dispute.caseId}</Text><Title order={2} size="h4">{milestone.description}</Title></div><Text fw={700} c={dispute.status === 'OPEN' ? 'orange' : 'green'}>{dispute.status === 'OPEN' ? 'Open' : 'Resolved'}</Text></Group>
            <Text size="sm">Amount: <Mono>{formatEther(BigInt(milestone.amountWei))} ETH</Mono></Text>
            <Text size="sm">Evidence deadline: {new Date(deadlineMs).toLocaleString()}</Text>
            <Text size="xs" c="dimmed">Opened {new Date(dispute.openedAt * 1000).toLocaleString()} by {dispute.openedBy}</Text>
            {dispute.status === 'RESOLVED' && <Alert color="green">Ruling: {dispute.payFreelancer ? 'credit the freelancer' : 'refund the client'}. The recipient can withdraw from the project page.</Alert>}
          </Stack></Card>
          <Stack gap="sm"><Title order={2} size="h4">Evidence hashes</Title>{(isClient || isFreelancer || isArbitrator) && !privateRecords && <Button variant="light" w="fit-content" loading={privateLoading} onClick={loadPrivateEvidence}>Unlock original text with wallet</Button>}<HashList label="Client" hashes={dispute.clientHashes} records={privateRecords} /><HashList label="Freelancer" hashes={dispute.freelancerHashes} records={privateRecords} /><Text size="xs" c="dimmed">Hashes are public on-chain. Original text is visible here only after the author saves it and a project participant unlocks it with a wallet signature.</Text>{privateError && <Alert color="red">{privateError}</Alert>}</Stack>
          {canEvidence && <Card withBorder p="md"><Stack gap="sm"><Title order={2} size="h4">Submit evidence</Title><Textarea label="Your statement" description="1–1000 characters. The original text is hashed exactly as entered." minRows={4} maxLength={1000} value={content} onChange={(event) => setContent(event.currentTarget.value)} /><Alert color="yellow">Only the hash goes on-chain. After six confirmed blocks, the app will verify the event and privately save the text. Keep this page open and retain a copy until it says saved.</Alert><Group gap="xs"><Button variant="light" leftSection={<IconCopy size={15} />} disabled={!content || !navigator.clipboard} onClick={() => navigator.clipboard.writeText(content)}>Copy text</Button><Button loading={pendingAction === 'evidence'} disabled={!ready || !content} onClick={() => performAction('evidence')}>Submit evidence hash</Button></Group></Stack></Card>}
          {(isClient || isFreelancer) && <RecoverContentForm projectId={projectId} milestoneIndex={milestoneIndex} caseId={dispute.caseId} kind="EVIDENCE" signer={signer} address={address} onSaved={() => loadPrivateEvidence()} />}
          {isArbitrator && dispute.status === 'OPEN' && <Card withBorder p="md"><Stack gap="sm"><Title order={2} size="h4">Arbitrator decision</Title><Text size="sm" c="dimmed">Both parties must submit evidence, or the three-day evidence period must end. The selected party receives credit and withdraws separately.</Text><Group gap="xs"><Button disabled={!ready || !canResolve} onClick={() => setDecision('payFreelancer')}>Pay freelancer</Button><Button color="red" variant="light" disabled={!ready || !canResolve} onClick={() => setDecision('refundClient')}>Refund client</Button></Group>{!canResolve && <Text size="xs" c="dimmed">Waiting for both statements or the evidence deadline.</Text>}</Stack></Card>}
          {transactionHash && <Alert color="green" title="Transaction submitted"><Anchor href={`${blockExplorerUrl(TARGET_CHAIN_ID)}/tx/${transactionHash}`} target="_blank" rel="noreferrer" size="sm">View transaction <IconExternalLink size={14} /></Anchor></Alert>}
          {currentContentSave?.status === 'waiting' && <Alert color="blue" title="Saving original evidence">Waiting for six confirmed blocks, then the app will verify and save the text. Keep this page open.</Alert>}
          {currentContentSave?.status === 'failed' && <Alert color="yellow" title="Transaction succeeded; text was not saved"><Stack align="flex-start" gap="xs"><Text size="sm">{currentContentSave.error}</Text><Button size="xs" variant="light" onClick={() => persistEvidence(currentContentSave)}>Retry saving evidence</Button></Stack></Alert>}
          {currentContentSave?.status === 'saved' && <Alert color="green" title="Original evidence saved">Project participants can unlock and read it.</Alert>}
          <Button variant="light" leftSection={<IconRefresh size={16} />} w="fit-content" onClick={() => setRefreshKey((key) => key + 1)}>Refresh case</Button>
        </>
      )}
      <Modal opened={Boolean(decision)} onClose={() => setDecision(null)} title="Confirm final ruling" centered><Stack gap="md"><Text size="sm">{decision === 'payFreelancer' ? 'Credit the freelancer' : 'Refund the client'} {milestone ? formatEther(BigInt(milestone.amountWei)) : ''} ETH for this milestone. This ruling is final.</Text><Group justify="flex-end"><Button variant="default" onClick={() => setDecision(null)}>Back</Button><Button color={decision === 'refundClient' ? 'red' : 'blue'} onClick={() => performAction(decision)}>Confirm in wallet</Button></Group></Stack></Modal>
    </Stack>
  )
}
