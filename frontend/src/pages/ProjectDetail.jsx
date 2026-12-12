import { ActionIcon, Alert, Anchor, Button, Card, Center, Group, Modal, SimpleGrid, Skeleton, Stack, Text, Textarea, TextInput, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconArrowLeft, IconExternalLink, IconRefresh } from '@tabler/icons-react'
import { formatEther } from 'ethers'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getProjectById } from '../api/projects.js'
import { getPrivateContent, getPrivateMetadata, savePrivateContent, savePrivateMetadata } from '../api/privateContent.js'
import { AddressText } from '../components/AddressText.jsx'
import { GasEstimate } from '../components/GasEstimate.jsx'
import { MilestoneCard } from '../components/MilestoneCard.jsx'
import { Mono } from '../components/Mono.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { useWallet } from '../hooks/useWallet.js'
import { formatEth } from '../utils/format.js'
import { coreAddress, estimateEscrowActionGas, getCreditWei, getProjectAfterTransaction, sendMilestoneAction, sendProjectAction } from '../web3/escrow.js'
import { getArbitrationTimeout } from '../web3/disputes.js'
import { blockExplorerUrl, switchToSepolia, TARGET_CHAIN_ID } from '../web3/wallet.js'

export function ProjectDetail() {
  const { projectId } = useParams()
  const { address, chainId, provider, signer } = useWallet()
  const [refreshKey, setRefreshKey] = useState(0)
  const [pendingAction, setPendingAction] = useState(null)
  const [confirmRequest, setConfirmRequest] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [transactionHash, setTransactionHash] = useState(null)
  const [confirmedTx, setConfirmedTx] = useState(null)
  const [liveSnapshot, setLiveSnapshot] = useState(null)
  const [pollTimedOut, setPollTimedOut] = useState(false)
  const [credit, setCredit] = useState(null)
  const [creditRefreshKey, setCreditRefreshKey] = useState(0)
  const [privateState, setPrivateState] = useState(null)
  const [privateLoading, setPrivateLoading] = useState(false)
  const [privateError, setPrivateError] = useState(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [metadataSaving, setMetadataSaving] = useState(false)
  const [metadataEditing, setMetadataEditing] = useState(false)
  const [contentSave, setContentSave] = useState(null)
  const [arbitrationTimeout, setArbitrationTimeout] = useState(null)
  const [nowMs, setNowMs] = useState(null)
  const [result, setResult] = useState({ loading: true, project: null, error: null })

  useEffect(() => {
    let active = true
    if (provider && chainId === TARGET_CHAIN_ID) getArbitrationTimeout(provider).then((seconds) => { if (active) setArbitrationTimeout(seconds) })
    return () => { active = false }
  }, [provider, chainId])

  useEffect(() => {
    const update = () => setNowMs(Date.now())
    update()
    const timer = window.setInterval(update, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setResult({ loading: true, project: null, error: null })
      try {
        const project = await getProjectById(projectId)
        if (!cancelled) setResult({ loading: false, project, error: null })
      } catch (error) {
        if (!cancelled) setResult({ loading: false, project: null, error })
      }
    }
    load()
    return () => { cancelled = true }
  }, [projectId, refreshKey])

  const confirmedBlock = confirmedTx?.projectId === projectId ? confirmedTx.blockNumber : null

  useEffect(() => {
    if (confirmedBlock == null) return
    let cancelled = false
    let checking = false
    const startedAt = Date.now()
    const timer = window.setInterval(async () => {
      if (checking) return
      if (Date.now() - startedAt >= 60_000) {
        setPollTimedOut(true)
        window.clearInterval(timer)
        return
      }
      checking = true
      try {
        const project = await getProjectById(projectId)
        if (!cancelled) {
          setResult((previous) => ({ ...previous, loading: false, project, error: null }))
          if (project.readBlock >= confirmedBlock) window.clearInterval(timer)
        }
      } catch {
        // A temporary API failure does not change the confirmed chain transaction.
      } finally {
        checking = false
      }
    }, 3_000)
    return () => { cancelled = true; window.clearInterval(timer) }
  }, [projectId, confirmedBlock])

  useEffect(() => {
    if (!provider || !address || chainId !== TARGET_CHAIN_ID || !coreAddress()) return
    let cancelled = false
    getCreditWei(provider, projectId, address)
      .then((value) => { if (!cancelled) setCredit({ address, projectId, value }) })
      .catch(() => { if (!cancelled) setCredit({ address, projectId, value: null }) })
    return () => { cancelled = true }
  }, [provider, address, chainId, projectId, creditRefreshKey])

  async function loadPrivateData() {
    if (!signer || !address) return
    setPrivateLoading(true)
    setPrivateError(null)
    try {
      const metadata = await getPrivateMetadata(projectId, signer, address)
      const records = await getPrivateContent(projectId, signer, address)
      setPrivateState({ address: address.toLowerCase(), projectId, metadata, records })
      setEditTitle(metadata.title || '')
      setEditDescription(metadata.description || '')
    } catch (failure) {
      setPrivateError(failure?.response?.data?.error?.message || failure?.shortMessage || failure?.message || 'Could not open private details')
    } finally {
      setPrivateLoading(false)
    }
  }

  async function saveMetadata() {
    if (!signer || !address || metadataSaving) return
    setMetadataSaving(true)
    setPrivateError(null)
    try {
      const metadata = await savePrivateMetadata(projectId, editTitle, editDescription, signer, address)
      setPrivateState((previous) => previous ? { ...previous, metadata } : previous)
      setMetadataEditing(false)
      setRefreshKey((key) => key + 1)
      notifications.show({ title: 'Project details saved', message: 'The title is public; the description is available to project participants.', color: 'green' })
    } catch (failure) {
      setPrivateError(failure?.response?.data?.error?.message || failure?.shortMessage || failure?.message || 'Could not save project details')
    } finally {
      setMetadataSaving(false)
    }
  }

  async function persistConfirmedText(request, receipt) {
    const pending = { address: address?.toLowerCase(), projectId, request, receipt }
    setContentSave({ ...pending, status: 'waiting', error: null })
    try {
      const record = await savePrivateContent({
        projectId: Number(projectId),
        milestoneIndex: request.milestoneIndex,
        kind: request.action === 'revise' ? 'REVISION_REASON' : 'WORK',
        body: request.content,
        txHash: receipt.hash,
      }, signer, address)
      setContentSave({ ...pending, status: 'saved', error: null })
      setPrivateState((previous) => previous?.projectId === projectId && previous.address === address.toLowerCase()
        ? { ...previous, records: [...previous.records.filter((item) => item.id !== record.id), record] }
        : previous)
      notifications.show({ title: 'Original text saved', message: 'Project participants can now read the verified text.', color: 'green' })
    } catch (failure) {
      const message = failure?.response?.data?.error?.message || failure?.shortMessage || failure?.message || 'Could not save original text'
      setContentSave({ ...pending, status: 'failed', error: message })
      notifications.show({ title: 'Transaction confirmed; text not saved', message: 'Keep the original text and retry saving it.', color: 'yellow' })
    }
  }

  async function performAction(request) {
    if (!signer || pendingAction) return
    const actionKey = request.milestoneIndex == null ? request.action : `${request.action}-${request.milestoneIndex}`
    setPendingAction(actionKey)
    setActionError(null)
    setTransactionHash(null)
    setConfirmedTx(null)
    setLiveSnapshot(null)
    setPollTimedOut(false)
    try {
      const receipt = request.milestoneIndex == null
        ? await sendProjectAction({
          signer, projectId, action: request.action, totalWei: project.totalWei,
          onSubmitted: setTransactionHash,
        })
        : await sendMilestoneAction({
          signer, projectId, milestoneIndex: request.milestoneIndex,
          action: request.action, content: request.content,
          onSubmitted: setTransactionHash,
        })
      setTransactionHash(receipt.hash)
      setConfirmedTx({ projectId, blockNumber: receipt.blockNumber })
      setRefreshKey((key) => key + 1)
      setCreditRefreshKey((key) => key + 1)
      let liveLoaded = false
      try {
        const liveProject = await getProjectAfterTransaction(signer.provider, project, request.milestoneIndex, receipt.blockNumber)
        setLiveSnapshot({ projectId, blockNumber: receipt.blockNumber, project: liveProject })
        liveLoaded = true
      } catch {
        // The transaction still succeeded; the API will read the chain again.
      }
      notifications.show({
        title: 'Transaction confirmed',
        message: liveLoaded ? 'The new project state is visible here.' : 'Reloading project state from the app RPC.',
        color: liveLoaded ? 'green' : 'yellow',
      })
      if (request.content && ['submit', 'resubmit', 'revise'].includes(request.action)) {
        setPendingAction(null)
        await persistConfirmedText(request, receipt)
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

  function startAction(request) {
    if (['fund', 'cancel', 'approve', 'refund', 'withdraw', 'dispute'].includes(request.action)) {
      setConfirmRequest(request)
    } else {
      performAction(request)
    }
  }

  const { loading, project: apiProject, error } = result
  const apiCaughtUp = confirmedBlock != null && apiProject?.readBlock != null && apiProject.readBlock >= confirmedBlock
  const liveProject = liveSnapshot?.projectId === projectId && liveSnapshot.blockNumber === confirmedBlock && !apiCaughtUp ? liveSnapshot.project : null
  const project = liveProject || apiProject
  const currentUser = address?.toLowerCase()
  const isClient = Boolean(project && currentUser === project.client.toLowerCase())
  const isFreelancer = Boolean(project && currentUser === project.freelancer.toLowerCase())
  const isArbitrator = Boolean(project && currentUser === project.arbitrator.toLowerCase())
  const privateData = privateState?.projectId === projectId && privateState.address === currentUser ? privateState : null
  const currentContentSave = contentSave?.projectId === projectId && contentSave.address === currentUser ? contentSave : null
  const deadlinePassed = nowMs != null && project?.deadline && nowMs > new Date(project.deadline).getTime()
  const canAccept = isFreelancer && project.status === 'CREATED' && !deadlinePassed
  const canCancel = isClient && ['CREATED', 'ACCEPTED'].includes(project.status)
  const canFund = isClient && project.status === 'ACCEPTED' && nowMs != null && new Date(project.deadline).getTime() >= nowMs
  const creditWei = credit?.address?.toLowerCase() === currentUser && credit?.projectId === projectId && chainId === TARGET_CHAIN_ID ? credit.value : null
  const canWithdraw = Boolean((isClient || isFreelancer) && creditWei && BigInt(creditWei) > 0n)
  const hasAction = canAccept || canCancel || canFund || canWithdraw
  const transactionsReady = Boolean(coreAddress() && signer && chainId === TARGET_CHAIN_ID && (!confirmedBlock || apiCaughtUp || liveProject))
  const confirmTitle = confirmRequest && ({ fund: 'Confirm deposit', cancel: 'Cancel project?', approve: 'Approve payment?', refund: 'Refund expired milestone?', withdraw: 'Withdraw credit?', dispute: 'Raise dispute?' })[confirmRequest.action]
  const confirmAmount = confirmRequest?.action === 'fund' ? project?.totalWei : confirmRequest?.action === 'withdraw' ? creditWei : confirmRequest?.amountWei
  return (
    <Stack gap="md">
      <Group justify="space-between" gap="sm" wrap="nowrap">
        <Anchor component={Link} to="/projects" size="sm" w="fit-content">
          <Group gap={4}><IconArrowLeft size={16} />Projects</Group>
        </Anchor>
        <Group gap="xs" wrap="nowrap">
          <Button component={Link} to={`/activity?projectId=${projectId}`} size="xs" variant="light">History</Button>
          <ActionIcon variant="light" size={36} aria-label="Refresh project" title="Refresh project" onClick={() => { setRefreshKey((key) => key + 1); if (privateData) loadPrivateData() }}><IconRefresh size={18} /></ActionIcon>
        </Group>
      </Group>
      {loading && !liveProject ? (
        <Stack gap="sm"><Skeleton height={100} /><Skeleton height={160} /></Stack>
      ) : error && !liveProject ? (
        <Alert color="red" title={error.response?.status === 404 ? 'Project not found' : 'Project unavailable'}>
          {error.response?.data?.error?.message || error.message}
        </Alert>
      ) : project ? (
        <>
          <Text size="xs" c="dimmed">Read from Sepolia block {project.readBlock}</Text>
          {liveProject && <Alert color="blue" title="Latest on-chain state">This project reflects the successful transaction receipt while the app RPC refreshes. A chain reorganization could change this state.</Alert>}
          {isFreelancer && project.status === 'CREATED' && deadlinePassed && <Alert color="yellow">The deadline has passed. Accepting now would not allow the client to fund this project.</Alert>}
          <Card withBorder p="sm">
            <Stack gap="xs">
              <Group justify="space-between" align="flex-start" wrap="nowrap">
                <div>
                  <Text size="xs" c="dimmed">Project #{project.projectId}</Text>
                  <Title order={1} size="h2">{project.title || `Project #${project.projectId}`}</Title>
                </div>
                <StatusBadge status={project.status} />
              </Group>
              <SimpleGrid cols={2} spacing="xs" verticalSpacing="xs">
                <Stack gap={1}><Text size="xs" c="dimmed">Total escrow</Text><Mono size="lg" fw={700}>{formatEth(project.totalWei)} ETH</Mono></Stack>
                <Stack gap={1}><Text size="xs" c="dimmed">Unresolved</Text><Mono size="sm">{formatEth(project.unresolvedWei)} ETH</Mono></Stack>
                <Stack gap={1}><Text size="xs" c="dimmed">Deadline</Text><Text size="sm">{project.deadline ? new Date(project.deadline).toLocaleString() : '—'}</Text></Stack>
                {(isClient || isFreelancer) && creditWei != null && <Stack gap={1}><Text size="xs" c="dimmed">Withdrawable credit</Text><Mono size="sm">{formatEth(creditWei)} ETH</Mono></Stack>}
              </SimpleGrid>
              <Stack gap={0} pt={4} style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}>
                <Group gap="xs" mih={32}><Text size="sm" w={76}>Client</Text><AddressText address={project.client} chainId={project.chainId} /></Group>
                <Group gap="xs" mih={32}><Text size="sm" w={76}>Freelancer</Text><AddressText address={project.freelancer} chainId={project.chainId} /></Group>
                <Group gap="xs" mih={32}><Text size="sm" w={76}>Arbitrator</Text><AddressText address={project.arbitrator} chainId={project.chainId} /></Group>
              </Stack>
            </Stack>
          </Card>
          {(isClient || isFreelancer || isArbitrator) && <Card withBorder p="sm"><Stack gap="xs">
            <Group justify="space-between" wrap="nowrap" gap="xs">
              <Title order={2} size="h4">Private details</Title>
              {privateData && isClient && <Button size="xs" variant="default" onClick={() => { setEditTitle(privateData.metadata.title || ''); setEditDescription(privateData.metadata.description || ''); setMetadataEditing(true) }}>Edit details</Button>}
            </Group>
            {!privateData && <><Text size="xs" c="dimmed">Unlock the description, work statements, and revision notes for this project.</Text><Button size="sm" w="fit-content" variant="default" loading={privateLoading} onClick={loadPrivateData}>Unlock with wallet</Button></>}
            {privateData && <><Text size="xs" c="dimmed">Project description</Text><Text size="sm" className="original-text">{privateData.metadata.description || 'No description yet.'}</Text><Text size="xs" c="dimmed">Work statements and revision requests are shown with each milestone below.</Text></>}
            {privateError && <Alert color="red">{privateError}</Alert>}
          </Stack></Card>}
          {hasAction && (
            <Card withBorder p="sm">
              <Stack gap="xs">
                <Title order={2} size="h4">Project actions</Title>
                {!coreAddress() && <Alert color="yellow">Escrow transactions are unavailable until the deployed EscrowCore address is configured.</Alert>}
                {coreAddress() && chainId !== TARGET_CHAIN_ID && <Button variant="light" w="fit-content" onClick={() => switchToSepolia().catch((failure) => setActionError(failure?.message || 'Could not switch network'))}>Switch to Sepolia</Button>}
                <Group gap="sm">
                  {canAccept && <Button loading={pendingAction === 'accept'} disabled={!transactionsReady || Boolean(pendingAction)} onClick={() => startAction({ action: 'accept' })}>Accept project</Button>}
                  {canFund && <Button loading={pendingAction === 'fund'} disabled={!transactionsReady || Boolean(pendingAction)} onClick={() => startAction({ action: 'fund' })}>Fund escrow</Button>}
                  {canCancel && <Button variant="outline" color="red" loading={pendingAction === 'cancel'} disabled={!transactionsReady || Boolean(pendingAction)} onClick={() => startAction({ action: 'cancel' })}>Cancel unfunded project</Button>}
                  {canWithdraw && <Button loading={pendingAction === 'withdraw'} disabled={!transactionsReady || Boolean(pendingAction)} onClick={() => startAction({ action: 'withdraw' })}>Withdraw credit</Button>}
                </Group>
                {canFund && <Text size="xs" c="dimmed">Your wallet sends exactly the project total to EscrowCore.</Text>}
                {confirmedBlock && !apiCaughtUp && !liveProject && <Text size="xs" c="dimmed">Reload the project from Sepolia before another action.</Text>}
              </Stack>
            </Card>
          )}
          {!hasAction && project.status === 'FUNDED' && (isClient || isFreelancer) && !coreAddress() && <Alert color="yellow">Escrow transactions are unavailable until the deployed EscrowCore address is configured.</Alert>}
          {!hasAction && project.status === 'FUNDED' && (isClient || isFreelancer) && coreAddress() && chainId !== TARGET_CHAIN_ID && <Alert color="yellow" title="Switch to Sepolia"><Button size="sm" variant="light" onClick={() => switchToSepolia().catch((failure) => setActionError(failure?.message || 'Could not switch network'))}>Switch network</Button></Alert>}
          {actionError && <Alert color="red" title="Transaction failed">{actionError}</Alert>}
          {transactionHash && (
            <Alert color={confirmedBlock ? 'green' : 'blue'} title={confirmedBlock ? 'Transaction confirmed' : 'Transaction submitted'}>
              <Stack align="flex-start" gap="xs">
                <Anchor href={`${blockExplorerUrl(TARGET_CHAIN_ID)}/tx/${transactionHash}`} target="_blank" rel="noreferrer" size="sm">View transaction <IconExternalLink size={14} /></Anchor>
                {confirmedBlock && !apiCaughtUp && !pollTimedOut && <Text size="xs">Reloading the project directly from Sepolia.</Text>}
                {confirmedBlock && apiCaughtUp && <Text size="xs">The app RPC now shows this transaction.</Text>}
                {confirmedBlock && !apiCaughtUp && pollTimedOut && <Text size="xs" c="orange">Automatic RPC checks stopped after one minute. Use Refresh to try again.</Text>}
              </Stack>
            </Alert>
          )}
          {currentContentSave?.status === 'waiting' && <Alert color="blue" title="Saving original text">Verifying the confirmed transaction and saving the text. Keep this page open and retain a copy until it says saved.</Alert>}
          {currentContentSave?.status === 'failed' && <Alert color="yellow" title="Transaction succeeded; text was not saved"><Stack align="flex-start" gap="xs"><Text size="sm">{currentContentSave.error}</Text><Button size="xs" variant="light" onClick={() => persistConfirmedText(currentContentSave.request, currentContentSave.receipt)}>Retry saving text</Button></Stack></Alert>}
          {currentContentSave?.status === 'saved' && <Alert color="green" title="Original text saved">Project participants can unlock and read the verified text.</Alert>}
          <div>
            <Title order={2} size="h3" mb="xs">Milestones</Title>
            {project.milestones.length === 0 ? (
              <Center py="xl"><Text size="sm" c="dimmed">No milestones were returned by Sepolia.</Text></Center>
            ) : (
              <Stack gap="xs">
                {project.milestones.map((milestone) => <MilestoneCard
                  key={milestone.index}
                  project={project}
                  milestone={milestone}
                  isClient={isClient}
                  isFreelancer={isFreelancer}
                  nowMs={nowMs}
                  disabled={!transactionsReady}
                  pendingAction={pendingAction}
                  privateContent={privateData?.records.filter((item) => item.milestoneIndex === milestone.index && item.kind !== 'EVIDENCE')}
                  signer={signer}
                  address={address}
                  onRecovered={() => loadPrivateData()}
                  onAction={startAction}
                />)}
              </Stack>
            )}
          </div>
        </>
      ) : null}
      <Modal opened={Boolean(metadataEditing && isClient && privateData)} onClose={() => setMetadataEditing(false)} title="Edit project details" centered>
        <Stack gap="sm">
          <TextInput label="Public title" description="Shown in the project list; at most 120 characters." maxLength={120} value={editTitle} onChange={(event) => setEditTitle(event.currentTarget.value)} />
          <Textarea label="Private description" description="Only the three project participants can read it." minRows={4} maxLength={2000} value={editDescription} onChange={(event) => setEditDescription(event.currentTarget.value)} />
          {privateError && <Alert color="red">{privateError}</Alert>}
          <Group justify="flex-end"><Button variant="default" disabled={metadataSaving} onClick={() => setMetadataEditing(false)}>Cancel</Button><Button loading={metadataSaving} onClick={saveMetadata}>Save project details</Button></Group>
        </Stack>
      </Modal>
      <Modal opened={Boolean(confirmRequest)} onClose={() => setConfirmRequest(null)} title={confirmTitle || 'Confirm transaction'} centered>
        <Stack gap="md">
          <Text size="sm">{confirmRequest?.action === 'fund'
            ? 'Your wallet will deposit the full project amount into EscrowCore.'
            : confirmRequest?.action === 'approve'
              ? 'This will credit the freelancer. They can withdraw in a separate transaction.'
              : confirmRequest?.action === 'refund'
                ? 'This will credit the client for this expired, unsubmitted milestone.'
                : confirmRequest?.action === 'withdraw'
                  ? 'This will transfer your available credit from EscrowCore to your wallet.'
                  : confirmRequest?.action === 'dispute'
                    ? 'This will open a dispute case. The project arbitrator will decide this milestone after the evidence period or after both parties submit evidence.'
                  : 'This project has not been funded and will be cancelled.'}</Text>
          {confirmAmount != null && <Mono fw={700} style={{ overflowWrap: 'anywhere' }}>{formatEther(BigInt(confirmAmount))} ETH</Mono>}
          {confirmRequest?.action === 'dispute' && <Alert color="yellow">The selected arbitrator decides the dispute. {arbitrationTimeout == null ? 'This deployed contract has no timeout fallback.' : 'If no ruling arrives seven days after the evidence deadline, either party can settle with a 50/50 split.'}</Alert>}
          {confirmRequest && <GasEstimate key={`${confirmRequest.action}-${confirmRequest.milestoneIndex ?? ''}`} estimate={() => estimateEscrowActionGas({ signer, projectId, ...confirmRequest, totalWei: project.totalWei })} disabled={!transactionsReady} />}
          <Group justify="flex-end"><Button variant="default" onClick={() => setConfirmRequest(null)}>Back</Button><Button color={['cancel', 'refund'].includes(confirmRequest?.action) ? 'red' : 'blue'} onClick={() => { const selected = confirmRequest; setConfirmRequest(null); performAction(selected) }}>Confirm in wallet</Button></Group>
        </Stack>
      </Modal>
    </Stack>
  )
}
