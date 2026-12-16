import { Alert, Anchor, Button, Card, Divider, Group, Progress, Stack, Text, Textarea, TextInput, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { DateTimePicker } from '@mantine/dates'
import { IconArrowRight, IconExternalLink, IconPlus, IconTrash } from '@tabler/icons-react'
import { formatEther, getAddress, isAddress, parseEther, toUtf8Bytes } from 'ethers'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { savePrivateMetadata } from '../api/privateContent.js'
import { GasEstimate } from '../components/GasEstimate.jsx'
import { getProjectById } from '../api/projects.js'
import { useWallet } from '../hooks/useWallet.js'
import { formatDateTime } from '../utils/format.js'
import { createProjectOnChain, estimateCreateProjectGas, registryAddress } from '../web3/projects.js'
import { getArbitrationTimeout } from '../web3/disputes.js'
import { blockExplorerUrl, switchToSepolia, TARGET_CHAIN_ID } from '../web3/wallet.js'

const newMilestone = () => ({ description: '', amountEth: '' })
const STEP_LABELS = ['Project', 'Milestones', 'Review']

function validateParticipants({ title, description, address, freelancer, arbitrator, deadline }) {
  if (!title.trim() || title.trim().length > 120) return 'Enter a project name of 1–120 characters.'
  if (description.length > 2000) return 'Project description must be at most 2000 characters.'
  if (!address) return 'Connect your wallet in the top bar to create a project.'
  if (!isAddress(freelancer) || !isAddress(arbitrator)) return 'Enter valid freelancer and arbitrator addresses.'
  const participants = [address, freelancer, arbitrator].map((value) => getAddress(value).toLowerCase())
  if (new Set(participants).size !== 3) return 'Client, freelancer, and arbitrator must have different addresses.'
  const timestamp = Math.floor(new Date(deadline).getTime() / 1000)
  if (!Number.isSafeInteger(timestamp) || timestamp <= Math.floor(Date.now() / 1000)) {
    return 'Choose a future deadline.'
  }
  return null
}

function validateMilestones(milestones) {
  if (milestones.length < 1 || milestones.length > 10) return 'Add 1 to 10 milestones.'
  for (const [index, item] of milestones.entries()) {
    const length = toUtf8Bytes(item.description.trim()).length
    if (length < 1 || length > 200) return `Milestone ${index + 1} needs a description of 1–200 UTF-8 bytes.`
    if (!/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(item.amountEth.trim())) {
      return `Milestone ${index + 1} needs a valid ETH amount with at most 18 decimal places.`
    }
    try {
      if (parseEther(item.amountEth.trim()) <= 0n) return `Milestone ${index + 1} must be greater than zero.`
    } catch {
      return `Milestone ${index + 1} has an invalid ETH amount.`
    }
  }
  return null
}

function totalWei(milestones) {
  return milestones.reduce((sum, item) => {
    try { return sum + parseEther(item.amountEth.trim()) } catch { return sum }
  }, 0n)
}

export function CreateProject() {
  const { address, chainId, provider, signer } = useWallet()
  const [step, setStep] = useState(0)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [freelancer, setFreelancer] = useState('')
  const [arbitrator, setArbitrator] = useState('')
  const [deadline, setDeadline] = useState('')
  const [milestones, setMilestones] = useState([newMilestone()])
  const [error, setError] = useState(null)
  const [pending, setPending] = useState(false)
  const [submittedTx, setSubmittedTx] = useState(null)
  const [created, setCreated] = useState(null)
  const [available, setAvailable] = useState(false)
  const [lookupTimedOut, setLookupTimedOut] = useState(false)
  const [metadataState, setMetadataState] = useState({ status: 'idle', error: null })
  const [arbitrationTimeout, setArbitrationTimeout] = useState(null)
  const configured = Boolean(registryAddress())
  const onTargetChain = chainId === TARGET_CHAIN_ID
  const participantError = validateParticipants({ title, description, address, freelancer, arbitrator, deadline })
  const milestoneError = validateMilestones(milestones)

  useEffect(() => {
    let active = true
    if (provider && onTargetChain) getArbitrationTimeout(provider).then((seconds) => { if (active) setArbitrationTimeout(seconds) })
    return () => { active = false }
  }, [provider, onTargetChain])

  const saveCreatedMetadata = useCallback(async (project) => {
    if (!signer || address?.toLowerCase() !== project.clientAddress) {
      setMetadataState({ status: 'failed', error: 'Reconnect the client wallet to save the project name.' })
      return
    }
    setMetadataState({ status: 'saving', error: null })
    try {
      await savePrivateMetadata(project.projectId, project.title, project.description, signer, address)
      setMetadataState({ status: 'saved', error: null })
    } catch (failure) {
      setMetadataState({
        status: 'failed',
        error: failure?.response?.data?.error?.message || failure?.shortMessage || failure?.message || 'Could not save the project name',
      })
    }
  }, [signer, address])

  useEffect(() => {
    if (!created || available) return
    let cancelled = false
    let checking = false
    const startedAt = Date.now()
    async function check() {
      if (checking) return
      if (Date.now() - startedAt >= 60_000) {
        setLookupTimedOut(true)
        window.clearInterval(timer)
        return
      }
      checking = true
      try {
        const project = await getProjectById(created.projectId)
        if (!cancelled && project.readBlock >= created.blockNumber) {
          setAvailable(true)
          window.clearInterval(timer)
          saveCreatedMetadata(created)
        }
      } catch {
        // The backend RPC may briefly lag behind the wallet's receipt provider.
      } finally {
        checking = false
      }
    }
    const timer = window.setInterval(check, 3_000)
    check()
    return () => { cancelled = true; window.clearInterval(timer) }
  }, [created, available, saveCreatedMetadata])

  function next() {
    const problem = step === 0 ? participantError : milestoneError
    if (problem) { setError(problem); return }
    setError(null)
    setStep((current) => Math.min(current + 1, 2))
  }

  function changeMilestone(index, field, value) {
    setMilestones((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item))
  }

  async function submit() {
    const problem = participantError || milestoneError
    if (problem) { setError(problem); return }
    if (!configured || !signer || !onTargetChain || pending) return
    setPending(true)
    setError(null)
    setSubmittedTx(null)
    setAvailable(false)
    setLookupTimedOut(false)
    setMetadataState({ status: 'idle', error: null })
    try {
      if ((await signer.getAddress()).toLowerCase() !== address.toLowerCase()) {
        throw new Error('The active wallet account changed. Refresh and review the project again.')
      }
      const result = await createProjectOnChain({
        signer,
        freelancer: getAddress(freelancer),
        arbitrator: getAddress(arbitrator),
        deadline: Math.floor(new Date(deadline).getTime() / 1000),
        descriptions: milestones.map((item) => item.description.trim()),
        amountsWei: milestones.map((item) => parseEther(item.amountEth.trim())),
        onSubmitted: (hash) => setSubmittedTx(hash),
      })
      setCreated({ ...result, title: title.trim(), description, clientAddress: address.toLowerCase() })
      notifications.show({ title: 'Project created', message: `Project #${result.projectId} was confirmed on Sepolia.`, color: 'green' })
    } catch (failure) {
      const message = failure?.shortMessage || failure?.reason || failure?.message || 'Could not create the project.'
      setError(message)
      if (failure?.code !== 'ACTION_REJECTED' && failure?.code !== 4001) {
        notifications.show({ title: 'Project creation failed', message, color: 'red' })
      }
    } finally {
      setPending(false)
    }
  }

  return (
    <Stack gap="md" maw={720}>
      <div>
        <Title order={1} size="h2">Create project</Title>
        <Text size="sm" c="dimmed" mt={4}>Name the project, choose its people and deadline, then set milestone payments.</Text>
      </div>

      {!configured && <Alert color="yellow" title="Project creation is not configured">Set the deployed ProjectRegistry address in the frontend configuration to enable transactions.</Alert>}
      {configured && address && !onTargetChain && (
        <Alert color="yellow" title="Switch to Sepolia">
          <Stack align="flex-start" gap="xs">
            <Text size="sm">The connected wallet is on another network.</Text>
            <Button size="sm" variant="light" onClick={() => switchToSepolia().catch((failure) => setError(failure?.message || 'Could not switch network'))}>Switch network</Button>
          </Stack>
        </Alert>
      )}
      {!address && <Alert color="blue" title="Connect a wallet">Use the wallet button in the top bar. The connected address will be the client.</Alert>}

      {created ? (
        <Alert color="green" title={`Project #${created.projectId} created on Sepolia`}>
          <Stack gap="xs">
            <Text size="sm">Project name: {created.title}</Text>
            <Text size="sm">{available ? 'The project is available through the app.' : lookupTimedOut ? 'The transaction succeeded, but the app RPC has not returned this project yet.' : 'The transaction succeeded. Reading the new project directly from Sepolia.'}</Text>
            {!available && lookupTimedOut && <Alert color="yellow" title="Project read is still unavailable"><Stack gap="xs"><Text size="sm">Check the RPC connection, then try again.</Text><Button size="xs" variant="light" w="fit-content" onClick={() => { setLookupTimedOut(false); setCreated((current) => ({ ...current })) }}>Check again</Button></Stack></Alert>}
            {available && metadataState.status === 'saving' && <Text size="sm">Saving the project name and description. A gas-free wallet sign-in may be requested.</Text>}
            {available && metadataState.status === 'saved' && <Text size="sm">Project name and description saved.</Text>}
            {available && metadataState.status === 'failed' && <Alert color="yellow" title="Project created; name not saved"><Stack gap="xs"><Text size="sm">{metadataState.error}</Text><Button size="xs" variant="light" w="fit-content" onClick={() => saveCreatedMetadata(created)}>Retry saving name</Button></Stack></Alert>}
            {metadataState.status !== 'saved' && <Text size="xs" c="dimmed">Keep this page open until the project name is saved. You can also edit it later from the project details page.</Text>}
            <Anchor href={`${blockExplorerUrl(TARGET_CHAIN_ID)}/tx/${created.txHash}`} target="_blank" rel="noreferrer" size="sm">View transaction <IconExternalLink size={14} /></Anchor>
            <Button component={Link} to={available ? `/projects/${created.projectId}` : '/projects'} variant="light" w="fit-content">{available ? 'Open project' : 'Browse projects'}</Button>
          </Stack>
        </Alert>
      ) : (
        <>
          <div>
            <Group justify="space-between" mb={6}><Text size="sm" fw={600}>Step {step + 1} of 3</Text><Text size="sm" c="dimmed">{STEP_LABELS[step]}</Text></Group>
            <Progress value={(step + 1) * 100 / 3} size="sm" />
          </div>
          <Card withBorder p={{ base: 'sm', sm: 'md' }}>
            {step === 0 && (
              <Stack gap="sm">
                <Title order={2} size="h4">Project and participants</Title>
                <TextInput label="Project name" placeholder="e.g. Mobile app design" maxLength={120} value={title} onChange={(event) => setTitle(event.currentTarget.value)} required />
                <Textarea label="Project description" description="Optional; only the three project participants can read it." minRows={3} maxLength={2000} value={description} onChange={(event) => setDescription(event.currentTarget.value)} />
                <TextInput label="Client" value={address || 'Connect wallet'} readOnly description="The connected wallet creates and owns this project." />
                <TextInput label="Freelancer address" placeholder="0x…" value={freelancer} onChange={(event) => setFreelancer(event.currentTarget.value)} required autoComplete="off" />
                <TextInput label="Arbitrator address" placeholder="0x…" value={arbitrator} onChange={(event) => setArbitrator(event.currentTarget.value)} required autoComplete="off" />
                <DateTimePicker
                  label="Project deadline"
                  placeholder="Select date and time"
                  description="Your local time, using a 24-hour clock."
                  locale="en"
                  valueFormat="DD MMM YYYY, HH:mm"
                  dropdownType="modal"
                  modalProps={{ title: 'Project deadline', centered: true }}
                  value={deadline ? deadline.replace('T', ' ') : null}
                  onChange={(value) => setDeadline(value ? value.replace(' ', 'T') : '')}
                  timePickerProps={{ format: '24h', hoursInputLabel: 'Hours', minutesInputLabel: 'Minutes' }}
                  submitButtonProps={{ 'aria-label': 'Confirm deadline', title: 'Confirm deadline' }}
                  required
                />
              </Stack>
            )}
            {step === 1 && (
              <Stack gap="sm">
                <div><Title order={2} size="h4">Milestones</Title><Text size="sm" c="dimmed">Add up to 10 milestones. Each amount is paid in ETH.</Text></div>
                {milestones.map((item, index) => (
                  <Card key={index} withBorder p="sm">
                    <Stack gap="xs">
                      <Group justify="space-between"><Text fw={600} size="sm">Milestone {index + 1}</Text><Button variant="light" color="red" size="xs" leftSection={<IconTrash size={15} />} disabled={milestones.length === 1} onClick={() => setMilestones((items) => items.filter((_, itemIndex) => itemIndex !== index))}>Remove</Button></Group>
                      <TextInput label="Description" placeholder="Describe the deliverable" value={item.description} onChange={(event) => changeMilestone(index, 'description', event.currentTarget.value)} required />
                      <TextInput label="Amount (ETH)" inputMode="decimal" placeholder="0.1" value={item.amountEth} onChange={(event) => changeMilestone(index, 'amountEth', event.currentTarget.value)} required />
                    </Stack>
                  </Card>
                ))}
                <Group justify="space-between" wrap="wrap"><Button variant="light" leftSection={<IconPlus size={16} />} disabled={milestones.length >= 10} onClick={() => setMilestones((items) => [...items, newMilestone()])}>Add milestone</Button><Text fw={700}>Total: {formatEther(totalWei(milestones))} ETH</Text></Group>
              </Stack>
            )}
            {step === 2 && (
              <Stack gap="sm">
                <Title order={2} size="h4">Review project</Title>
                <Stack gap={4}><Text size="xs" c="dimmed">Project name</Text><Text size="sm">{title.trim()}</Text><Text size="xs" c="dimmed">Description (private)</Text><Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{description || 'None'}</Text><Text size="xs" c="dimmed">Client</Text><Text size="sm" style={{ overflowWrap: 'anywhere' }}>{address}</Text><Text size="xs" c="dimmed">Freelancer</Text><Text size="sm" style={{ overflowWrap: 'anywhere' }}>{freelancer}</Text><Text size="xs" c="dimmed">Arbitrator</Text><Text size="sm" style={{ overflowWrap: 'anywhere' }}>{arbitrator}</Text><Text size="xs" c="dimmed">Deadline</Text><Text size="sm">{formatDateTime(deadline)}</Text></Stack>
                <Divider />
                {milestones.map((item, index) => <Group key={index} justify="space-between" align="flex-start" wrap="nowrap"><Text size="sm" style={{ overflowWrap: 'anywhere' }}>{index + 1}. {item.description.trim()}</Text><Text size="sm" fw={600} style={{ whiteSpace: 'nowrap' }}>{item.amountEth} ETH</Text></Group>)}
                <Divider />
                <Group justify="space-between"><Text fw={700}>Total escrow</Text><Text fw={700}>{formatEther(totalWei(milestones))} ETH</Text></Group>
                <GasEstimate estimate={() => estimateCreateProjectGas({
                  signer, freelancer: getAddress(freelancer), arbitrator: getAddress(arbitrator),
                  deadline: Math.floor(new Date(deadline).getTime() / 1000),
                  descriptions: milestones.map((item) => item.description.trim()),
                  amountsWei: milestones.map((item) => parseEther(item.amountEth.trim())),
                })} disabled={!signer || !onTargetChain || Boolean(participantError || milestoneError)} />
                <Alert color="yellow" title="Choose an available arbitrator">Only this address can decide a dispute. {arbitrationTimeout == null ? 'The current contract has no timeout fallback; disputed funds can remain locked.' : 'If no ruling arrives seven days after the evidence deadline, either party can settle that milestone with a 50/50 split.'}</Alert>
                <Text size="xs" c="dimmed">The name and private description are saved to the app database after the transaction succeeds; your wallet may ask for a gas-free sign-in. Creation records the milestone amounts. Funding is a separate transaction after the freelancer accepts. Choose an arbitrator who can act if a dispute occurs.</Text>
              </Stack>
            )}
          </Card>
          {error && <Alert color="red" title="Check this step">{error}</Alert>}
          {submittedTx && <Alert color="blue" title="Transaction submitted"><Anchor href={`${blockExplorerUrl(TARGET_CHAIN_ID)}/tx/${submittedTx}`} target="_blank" rel="noreferrer" size="sm">View pending transaction <IconExternalLink size={14} /></Anchor></Alert>}
          <Group justify="space-between" wrap="nowrap">
            <Button variant="default" disabled={step === 0 || pending} onClick={() => { setStep((current) => current - 1); setError(null) }}>Back</Button>
            {step < 2 ? <Button rightSection={<IconArrowRight size={16} />} onClick={next}>Continue</Button> : <Button loading={pending} disabled={!configured || !address || !onTargetChain || Boolean(participantError || milestoneError)} onClick={submit}>Create on Sepolia</Button>}
          </Group>
        </>
      )}
    </Stack>
  )
}
