import { Alert, Button, Card, Group, Stack, Text, Textarea } from '@mantine/core'
import { IconCopy } from '@tabler/icons-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Mono } from './Mono.jsx'
import { HashVerifier } from './HashVerifier.jsx'
import { RecoverContentForm } from './RecoverContentForm.jsx'
import { StatusBadge } from './StatusBadge.jsx'
import { formatEth } from '../utils/format.js'

const ZERO_HASH = `0x${'0'.repeat(64)}`
const CONTENT_ACTIONS = {
  submit: 'Submit work',
  resubmit: 'Resubmit work',
  revise: 'Request revision',
}

export function MilestoneCard({ project, milestone, isClient, isFreelancer, nowMs, disabled, pendingAction, privateContent, signer, address, onRecovered, onAction }) {
  const [editorAction, setEditorAction] = useState(null)
  const [content, setContent] = useState('')
  const funded = project.status === 'FUNDED'
  const deadlineMs = new Date(project.deadline).getTime()
  const beforeDeadline = nowMs != null && nowMs <= deadlineMs
  const afterDeadline = nowMs != null && nowMs > deadlineMs
  const canSubmit = funded && isFreelancer && milestone.status === 'PENDING' && beforeDeadline
  const canResubmit = funded && isFreelancer && milestone.status === 'REVISION_REQUESTED'
  const canRevise = funded && isClient && milestone.status === 'SUBMITTED' && milestone.revisionCount === 0
  const canApprove = funded && isClient && milestone.status === 'SUBMITTED'
  const canRefund = funded && isClient && milestone.status === 'PENDING' && afterDeadline
  const reviewComplete = milestone.lastSubmittedAt && nowMs != null && nowMs >= new Date(milestone.lastSubmittedAt).getTime() + 7 * 24 * 60 * 60 * 1000
  const canDispute = funded && (isClient || isFreelancer) && (
    milestone.status === 'REVISION_REQUESTED' ||
    (milestone.status === 'SUBMITTED' && (isClient || reviewComplete))
  )
  const hasActions = canSubmit || canResubmit || canRevise || canApprove || canRefund || canDispute
  const key = (action) => `${action}-${milestone.index}`

  function openEditor(action) {
    setEditorAction(action)
    setContent('')
  }

  return (
    <Card withBorder p="md">
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
          <Stack gap={4} style={{ minWidth: 0 }}>
            <Text size="xs" c="dimmed">Milestone {milestone.index + 1}</Text>
            <Text fw={600} style={{ overflowWrap: 'anywhere' }}>{milestone.description}</Text>
            <Mono size="sm">{formatEth(milestone.amountWei)} ETH</Mono>
          </Stack>
          <StatusBadge status={milestone.status} size="sm" />
        </Group>
        {milestone.workHash && milestone.workHash !== ZERO_HASH && (
          <div>
            <Text size="xs" c="dimmed">Work hash</Text>
            <Mono size="xs" style={{ overflowWrap: 'anywhere' }}>{milestone.workHash}</Mono>
            <HashVerifier hash={milestone.workHash} />
          </div>
        )}
        {milestone.lastSubmittedAt && <Text size="xs" c="dimmed">Submitted {new Date(milestone.lastSubmittedAt).toLocaleString()}</Text>}
        {milestone.revisionReasonHash && milestone.revisionReasonHash !== ZERO_HASH && (
          <div><Text size="xs" c="dimmed">Revision reason hash</Text><Mono size="xs" style={{ overflowWrap: 'anywhere' }}>{milestone.revisionReasonHash}</Mono><HashVerifier hash={milestone.revisionReasonHash} /></div>
        )}
        {milestone.revisionCount > 0 && <Text size="xs" c="dimmed">Revision requested once</Text>}
        {milestone.resolvedAt && <Text size="xs" c="dimmed">Resolved {new Date(milestone.resolvedAt).toLocaleString()}</Text>}
        {privateContent?.map((record) => <Card key={record.id} withBorder p="sm"><Stack gap={4}><Text size="xs" fw={600}>{record.kind === 'WORK' ? 'Work statement' : 'Revision reason'} · {record.author.slice(0, 8)}…</Text><Text size="sm" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{record.body}</Text></Stack></Card>)}
        {hasActions && (
          <Group gap="xs">
            {canSubmit && <Button size="sm" disabled={disabled || Boolean(pendingAction)} onClick={() => openEditor('submit')}>Submit work</Button>}
            {canResubmit && <Button size="sm" disabled={disabled || Boolean(pendingAction)} onClick={() => openEditor('resubmit')}>Resubmit work</Button>}
            {canRevise && <Button size="sm" variant="light" disabled={disabled || Boolean(pendingAction)} onClick={() => openEditor('revise')}>Request revision</Button>}
            {canApprove && <Button size="sm" loading={pendingAction === key('approve')} disabled={disabled || Boolean(pendingAction)} onClick={() => onAction({ action: 'approve', milestoneIndex: milestone.index, amountWei: milestone.amountWei })}>Approve payment</Button>}
            {canRefund && <Button size="sm" color="red" variant="light" loading={pendingAction === key('refund')} disabled={disabled || Boolean(pendingAction)} onClick={() => onAction({ action: 'refund', milestoneIndex: milestone.index, amountWei: milestone.amountWei })}>Refund expired</Button>}
            {canDispute && <Button size="sm" variant="light" color="orange" loading={pendingAction === key('dispute')} disabled={disabled || Boolean(pendingAction)} onClick={() => onAction({ action: 'dispute', milestoneIndex: milestone.index, amountWei: milestone.amountWei })}>Raise dispute</Button>}
          </Group>
        )}
        {milestone.status === 'DISPUTED' && <Button component={Link} to={`/projects/${project.projectId}/milestones/${milestone.index}/dispute`} size="sm" variant="light" w="fit-content">View dispute</Button>}
        {editorAction && (
          <Stack gap="sm">
            <Textarea
              label={editorAction === 'revise' ? 'Revision reason' : 'Work statement'}
              description="1–1000 characters; original text is hashed exactly as entered."
              placeholder={editorAction === 'revise' ? 'Describe the requested change' : 'Describe the submitted work and where to find it'}
              minRows={3}
              maxLength={1000}
              value={content}
              onChange={(event) => setContent(event.currentTarget.value)}
            />
            <Alert color="yellow" title="Keep a copy of this text">
              Only its hash goes on-chain. After the transaction has six confirmed blocks, the app will verify the event and save this text for the project participants. Keep the page open and retain a copy until it says saved.
            </Alert>
            <Group gap="xs">
              <Button size="sm" variant="light" leftSection={<IconCopy size={15} />} disabled={!content || !navigator.clipboard} onClick={() => navigator.clipboard.writeText(content)}>Copy text</Button>
              <Button size="sm" loading={pendingAction === key(editorAction)} disabled={!content || disabled || Boolean(pendingAction)} onClick={() => onAction({ action: editorAction, milestoneIndex: milestone.index, content })}>{CONTENT_ACTIONS[editorAction]}</Button>
              <Button size="sm" variant="subtle" onClick={() => setEditorAction(null)}>Close</Button>
            </Group>
          </Stack>
        )}
        {(isClient || isFreelancer) && <RecoverContentForm
          projectId={project.projectId}
          milestoneIndex={milestone.index}
          kind={isFreelancer ? 'WORK' : 'REVISION_REASON'}
          signer={signer}
          address={address}
          onSaved={onRecovered}
        />}
      </Stack>
    </Card>
  )
}
