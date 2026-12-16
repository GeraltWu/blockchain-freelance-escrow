import { ActionIcon, Alert, Anchor, Button, Card, Group, Modal, Skeleton, Stack, Text, Textarea, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconArrowLeft, IconCopy, IconExternalLink, IconRefresh } from '@tabler/icons-react'
import { formatEther } from 'ethers'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getProjectById } from '../api/projects.js'
import { getPrivateContent, savePrivateContent } from '../api/privateContent.js'
import { Mono } from '../components/Mono.jsx'
import { AnchoredText } from '../components/AnchoredText.jsx'
import { AddressText } from '../components/AddressText.jsx'
import { RecoverContentForm } from '../components/RecoverContentForm.jsx'
import { GasEstimate } from '../components/GasEstimate.jsx'
import { useWallet } from '../hooks/useWallet.js'
import { formatDateTime } from '../utils/format.js'
import { estimateDisputeActionGas, getDispute, managerAddress, sendDisputeAction } from '../web3/disputes.js'
import { blockExplorerUrl, switchToSepolia, TARGET_CHAIN_ID } from '../web3/wallet.js'

function HashList({ label, address, hashes, records }) {
  return (
    <Card withBorder p="sm">
      <Stack gap="xs">
        <Text size="sm" fw={600}>{label} · {hashes.length}/3</Text>
        {hashes.length === 0 ? <Text size="xs" c="dimmed">No evidence submitted.</Text> : hashes.map((hash, index) => {
          const record = records?.find((item) => item.author.toLowerCase() === address.toLowerCase() && item.contentHash.toLowerCase() === hash.toLowerCase())
          return <AnchoredText key={`${hash}-${index}`} label={'Evidence ' + (index + 1)} hash={hash} record={record} timestamp={record?.createdAt} locked={records == null} />
        })}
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
  const [evidenceEditing, setEvidenceEditing] = useState(false)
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
        setEvidenceEditing(false)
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
  const canTimeout = dispute?.status === 'OPEN' && (isClient || isFreelancer) && dispute.timeoutDeadline != null && nowMs != null && nowMs >= dispute.timeoutDeadline * 1000
  const splitFreelancerWei = milestone ? BigInt(milestone.amountWei) / 2n : 0n
  const splitClientWei = milestone ? BigInt(milestone.amountWei) - splitFreelancerWei : 0n
  const ready = Boolean(signer && chainId === TARGET_CHAIN_ID && managerAddress() && !pendingAction)

  return (
    <Stack gap="md" maw={760}>
      <Group justify="space-between" gap="xs" wrap="nowrap">
        <Anchor component={Link} to={`/projects/${projectId}`} size="sm" w="fit-content"><Group gap={4} wrap="nowrap"><IconArrowLeft size={16} />Project #{projectId}</Group></Anchor>
        <ActionIcon variant="light" size={36} aria-label="Refresh case" title="Refresh case" onClick={() => { setRefreshKey((key) => key + 1); if (privateRecords != null) loadPrivateEvidence() }}><IconRefresh size={18} /></ActionIcon>
      </Group>
      <div><Title order={1} size="h2">Milestone dispute</Title><Text size="sm" c="dimmed" mt={4}>Project #{projectId} · Milestone {Number(milestoneIndex) + 1}</Text></div>
      {!managerAddress() && <Alert color="yellow" title="Dispute contract unavailable">Configure the deployed DisputeManager address to view this case.</Alert>}
      {!provider && <Alert color="blue" title="Connect a wallet">Connect a wallet in the top bar to read this dispute.</Alert>}
      {provider && chainId !== TARGET_CHAIN_ID && <Alert color="yellow" title="Switch to Sepolia"><Button size="sm" variant="light" onClick={() => switchToSepolia().catch((failure) => setActionError(failure?.message || 'Could not switch network'))}>Switch network</Button></Alert>}
      {actionError && <Alert color="red" title="Transaction or network error">{actionError}</Alert>}
      {loading && provider && chainId === TARGET_CHAIN_ID ? <Stack gap="sm"><Skeleton height={120} /><Skeleton height={120} /></Stack> : null}
      {error && <Alert color="red" title="Could not load dispute"><Stack align="flex-start" gap="xs"><Text size="sm">{error.response?.data?.error?.message || error.message}</Text><ActionIcon variant="light" size={36} aria-label="Retry loading dispute" title="Retry loading dispute" onClick={() => setRefreshKey((key) => key + 1)}><IconRefresh size={18} /></ActionIcon></Stack></Alert>}
      {!loading && !error && !dispute && project && <Alert color="blue" title="No case found">The chain does not have a dispute case for this milestone yet.</Alert>}
      {provider && chainId === TARGET_CHAIN_ID && project && milestone && dispute && (
        <>
          <Card withBorder p="sm"><Stack gap="xs">
            <Group justify="space-between" align="flex-start"><div><Text size="xs" c="dimmed">Case #{dispute.caseId}</Text><Title order={2} size="h4">{milestone.description}</Title></div><Text fw={700} c={dispute.status === 'OPEN' ? 'orange' : 'green'}>{dispute.status === 'OPEN' ? 'Open' : dispute.status === 'TIMED_OUT' ? 'Timed out' : 'Resolved'}</Text></Group>
            <Text size="sm">Amount: <Mono>{formatEther(BigInt(milestone.amountWei))} ETH</Mono></Text>
            <Text size="sm">Evidence deadline: {formatDateTime(deadlineMs)}</Text>
            <Text size="xs" c="dimmed">Opened {formatDateTime(dispute.openedAt * 1000)}</Text>
            <Group gap="xs" wrap="nowrap"><Text size="xs" c="dimmed">Opened by</Text><AddressText address={dispute.openedBy} chainId={project.chainId} size="xs" /></Group>
            {dispute.status === 'RESOLVED' && <Alert color="green">Ruling: {dispute.payFreelancer ? 'credit the freelancer' : 'refund the client'}. The recipient can withdraw from the project page.</Alert>}
            {dispute.status === 'TIMED_OUT' && <Alert color="green">No arbitrator ruling arrived. Client received {formatEther(splitClientWei)} ETH credit; freelancer received {formatEther(splitFreelancerWei)} ETH credit. Each can withdraw from the project page.</Alert>}
          </Stack></Card>
          <Stack gap="xs">
            <Group justify="space-between" wrap="nowrap" gap="xs">
              <Title order={2} size="h4">Evidence</Title>
              {(isClient || isFreelancer || isArbitrator) && !privateRecords && <Button size="xs" variant="default" loading={privateLoading} onClick={loadPrivateEvidence}>Unlock text</Button>}
            </Group>
            <Text size="xs" c="dimmed">Each statement has its own hash and verification. Original text is private to project participants.</Text>
            <HashList label="Client" address={project.client} hashes={dispute.clientHashes} records={privateRecords} />
            <HashList label="Freelancer" address={project.freelancer} hashes={dispute.freelancerHashes} records={privateRecords} />
            {privateError && <Alert color="red">{privateError}</Alert>}
          </Stack>
          {canEvidence && <Card withBorder p="sm">
            <Stack gap="xs">
              <Title order={2} size="h4">Your evidence</Title>
              <Text size="xs" c="dimmed">Add a statement for the arbitrator. Up to three statements per party.</Text>
              <Button size="sm" w="fit-content" disabled={!ready} onClick={() => { setActionError(null); setEvidenceEditing(true) }}>Submit evidence</Button>
            </Stack>
          </Card>}
          {((isClient && dispute.clientHashes.length > 0) || (isFreelancer && dispute.freelancerHashes.length > 0)) && <RecoverContentForm projectId={projectId} milestoneIndex={milestoneIndex} caseId={dispute.caseId} kind="EVIDENCE" signer={signer} address={address} onSaved={() => loadPrivateEvidence()} />}
          {isArbitrator && dispute.status === 'OPEN' && <Card withBorder p="sm"><Stack gap="xs"><Title order={2} size="h4">Arbitrator decision</Title><Text size="sm" c="dimmed">Both parties must submit evidence, or the three-day evidence period must end. The selected party receives credit and withdraws separately.</Text><Group gap="xs"><Button disabled={!ready || !canResolve} onClick={() => setDecision('payFreelancer')}>Pay freelancer</Button><Button color="red" variant="outline" disabled={!ready || !canResolve} onClick={() => setDecision('refundClient')}>Refund client</Button></Group>{!canResolve && <Text size="xs" c="dimmed">Waiting for both statements or the evidence deadline.</Text>}</Stack></Card>}
          {canTimeout && <Card withBorder p="sm"><Stack gap="xs"><Title order={2} size="h4">Arbitration timed out</Title><Text size="sm">Either party can settle this milestone now. Client gets {formatEther(splitClientWei)} ETH; freelancer gets {formatEther(splitFreelancerWei)} ETH. Both withdraw separately.</Text><Button w="fit-content" onClick={() => setDecision('timeoutSplit')}>Settle with 50/50 split</Button></Stack></Card>}
          {transactionHash && <Alert color="green" title="Transaction submitted"><Anchor href={`${blockExplorerUrl(TARGET_CHAIN_ID)}/tx/${transactionHash}`} target="_blank" rel="noreferrer" size="sm">View transaction <IconExternalLink size={14} /></Anchor></Alert>}
          {currentContentSave?.status === 'waiting' && <Alert color="blue" title="Saving original evidence">Verifying the confirmed transaction and saving the text. Keep this page open until it says saved.</Alert>}
          {currentContentSave?.status === 'failed' && <Alert color="yellow" title="Transaction succeeded; text was not saved"><Stack align="flex-start" gap="xs"><Text size="sm">{currentContentSave.error}</Text><Button size="xs" variant="light" onClick={() => persistEvidence(currentContentSave)}>Retry saving evidence</Button></Stack></Alert>}
          {currentContentSave?.status === 'saved' && <Alert color="green" title="Original evidence saved">Project participants can unlock and read it.</Alert>}
          {dispute.status === 'OPEN' && <Alert color="yellow">{dispute.timeoutDeadline == null ? 'This deployed contract has no timeout fallback. If the arbitrator becomes unavailable, these funds can remain locked.' : `The arbitrator can decide this case. If no ruling arrives by ${formatDateTime(dispute.timeoutDeadline * 1000)}, either party can settle it with a 50/50 split.`}</Alert>}
        </>
      )}
      <Modal opened={Boolean(evidenceEditing && canEvidence)} onClose={() => setEvidenceEditing(false)} title="Submit evidence" centered>
        <Stack gap="sm">
          <Textarea label="Your statement" description="1–1000 characters. Spaces and line breaks are preserved." minRows={4} maxLength={1000} value={content} onChange={(event) => setContent(event.currentTarget.value)} />
          <Text size="xs" c="dimmed">Keep a copy until the original evidence is saved. Only its hash goes on-chain.</Text>
          {actionError && <Alert color="red">{actionError}</Alert>}
          <GasEstimate key={content} estimate={() => estimateDisputeActionGas({ signer, caseId: dispute.caseId, action: 'evidence', content })} disabled={!ready || !content} />
          <Group justify="space-between" gap="xs">
            <ActionIcon variant="subtle" color="gray" size={36} aria-label="Copy evidence statement" title="Copy text" disabled={!content || !navigator.clipboard} onClick={() => navigator.clipboard.writeText(content)}><IconCopy size={16} /></ActionIcon>
            <Group gap="xs"><Button size="sm" variant="default" disabled={Boolean(pendingAction)} onClick={() => setEvidenceEditing(false)}>Cancel</Button><Button size="sm" loading={pendingAction === 'evidence'} disabled={!ready || !content} onClick={() => performAction('evidence')}>Submit evidence hash</Button></Group>
          </Group>
        </Stack>
      </Modal>
      <Modal opened={Boolean(decision)} onClose={() => setDecision(null)} title={decision === 'timeoutSplit' ? 'Confirm timeout settlement' : 'Confirm final ruling'} centered><Stack gap="md"><Text size="sm">{decision === 'timeoutSplit' ? `This is final. Client receives ${formatEther(splitClientWei)} ETH credit and freelancer receives ${formatEther(splitFreelancerWei)} ETH credit.` : `${decision === 'payFreelancer' ? 'Credit the freelancer' : 'Refund the client'} ${milestone ? formatEther(BigInt(milestone.amountWei)) : ''} ETH for this milestone. This ruling is final.`}</Text>{decision && <GasEstimate key={decision} estimate={() => estimateDisputeActionGas({ signer, caseId: dispute.caseId, action: decision })} disabled={!ready} />}<Group justify="flex-end"><Button variant="default" onClick={() => setDecision(null)}>Back</Button><Button color={decision === 'refundClient' ? 'red' : 'blue'} onClick={() => performAction(decision)}>Confirm in wallet</Button></Group></Stack></Modal>
    </Stack>
  )
}
