import { ActionIcon, Button, Card, Group, Modal, Stack, Text, Textarea } from '@mantine/core'
import { IconCopy } from '@tabler/icons-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Mono } from './Mono.jsx'
import { AnchoredText } from './AnchoredText.jsx'
import { GasEstimate } from './GasEstimate.jsx'
import { RecoverContentForm } from './RecoverContentForm.jsx'
import { StatusBadge } from './StatusBadge.jsx'
import { formatDateTime, formatEth } from '../utils/format.js'
import { estimateEscrowActionGas } from '../web3/escrow.js'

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

  const hasWork = milestone.workHash && milestone.workHash !== ZERO_HASH
  const hasRevision = milestone.revisionReasonHash && milestone.revisionReasonHash !== ZERO_HASH
  const records = [...(privateContent || [])].sort((a, b) => a.blockNumber - b.blockNumber || a.logIndex - b.logIndex || a.id - b.id)
  const workRecords = records.filter((record) => record.kind === 'WORK')
  const currentWork = [...workRecords].reverse().find((record) => record.contentHash.toLowerCase() === milestone.workHash?.toLowerCase())
  const revision = [...records].reverse().find((record) => record.kind === 'REVISION_REASON' && record.contentHash.toLowerCase() === milestone.revisionReasonHash?.toLowerCase())
  const previousWork = workRecords.filter((record) => record.id !== currentWork?.id)
  const editorAvailable = editorAction === 'submit' ? canSubmit : editorAction === 'resubmit' ? canResubmit : editorAction === 'revise' && canRevise
  const canRecover = (isFreelancer && hasWork) || (isClient && hasRevision)

  return (
    <Card withBorder p="sm">
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
          <Stack gap={4} style={{ minWidth: 0 }}>
            <Text size="xs" c="dimmed">Milestone {milestone.index + 1}</Text>
            <Text fw={600} style={{ overflowWrap: 'anywhere' }}>{milestone.description}</Text>
            <Mono size="sm" fw={600}>{formatEth(milestone.amountWei)} ETH</Mono>
          </Stack>
          <StatusBadge status={milestone.status} size="sm" />
        </Group>

        {hasWork && <AnchoredText label="Latest submission" hash={milestone.workHash} record={currentWork} timestamp={milestone.lastSubmittedAt} locked={privateContent == null} />}
        {hasRevision && <AnchoredText label="Revision request · 1 of 1" hash={milestone.revisionReasonHash} record={revision} timestamp={revision?.createdAt} locked={privateContent == null} />}
        {previousWork.length > 0 && (
          <details className="utility-details">
            <summary>Earlier submissions ({previousWork.length})</summary>
            <Stack gap="xs" pb="xs">
              {previousWork.map((record, index) => <AnchoredText key={record.id} label={'Submission ' + (index + 1)} hash={record.contentHash} record={record} timestamp={record.createdAt} />)}
            </Stack>
          </details>
        )}
        {milestone.resolvedAt && <Text size="xs" c="dimmed">Settled {formatDateTime(milestone.resolvedAt)}</Text>}

        {hasActions && (
          <Stack gap="xs" className="card-actions">
            <Text size="xs" fw={600}>Actions</Text>
            <Group gap="xs">
              {canSubmit && <Button size="sm" disabled={disabled || Boolean(pendingAction)} onClick={() => openEditor('submit')}>Submit work</Button>}
              {canResubmit && <Button size="sm" disabled={disabled || Boolean(pendingAction)} onClick={() => openEditor('resubmit')}>Resubmit work</Button>}
              {canApprove && <Button size="sm" loading={pendingAction === key('approve')} disabled={disabled || Boolean(pendingAction)} onClick={() => onAction({ action: 'approve', milestoneIndex: milestone.index, amountWei: milestone.amountWei })}>Approve payment</Button>}
              {canRevise && <Button size="sm" variant="default" disabled={disabled || Boolean(pendingAction)} onClick={() => openEditor('revise')}>Request revision</Button>}
              {canRefund && <Button size="sm" color="red" variant="outline" loading={pendingAction === key('refund')} disabled={disabled || Boolean(pendingAction)} onClick={() => onAction({ action: 'refund', milestoneIndex: milestone.index, amountWei: milestone.amountWei })}>Refund expired</Button>}
              {canDispute && <Button size="sm" variant="light" color="orange" loading={pendingAction === key('dispute')} disabled={disabled || Boolean(pendingAction)} onClick={() => onAction({ action: 'dispute', milestoneIndex: milestone.index, amountWei: milestone.amountWei })}>Raise dispute</Button>}
            </Group>
          </Stack>
        )}
        {['DISPUTED', 'SPLIT'].includes(milestone.status) && <Button component={Link} to={'/projects/' + project.projectId + '/milestones/' + milestone.index + '/dispute'} size="sm" variant="default" w="fit-content">View dispute</Button>}
        {canRecover && <RecoverContentForm
          projectId={project.projectId}
          milestoneIndex={milestone.index}
          kind={isFreelancer ? 'WORK' : 'REVISION_REASON'}
          signer={signer}
          address={address}
          onSaved={onRecovered}
        />}
      </Stack>

      <Modal opened={Boolean(editorAction && editorAvailable)} onClose={() => setEditorAction(null)} title={CONTENT_ACTIONS[editorAction] || 'Work statement'} centered>
        <Stack gap="sm">
          <Textarea
            label={editorAction === 'revise' ? 'Revision reason' : 'Work statement'}
            description="1–1000 characters. Spaces and line breaks are preserved."
            placeholder={editorAction === 'revise' ? 'Describe the requested change' : 'Describe the submitted work and where to find it'}
            minRows={4}
            maxLength={1000}
            value={content}
            onChange={(event) => setContent(event.currentTarget.value)}
          />
          <Text size="xs" c="dimmed">Keep a copy until the app confirms the original text is saved. Only its hash goes on-chain.</Text>
          <GasEstimate key={editorAction + '-' + content} estimate={() => estimateEscrowActionGas({ signer, projectId: project.projectId, milestoneIndex: milestone.index, action: editorAction, content })} disabled={!content || disabled || Boolean(pendingAction)} />
          <Group justify="space-between" gap="xs">
            <ActionIcon variant="subtle" color="gray" size={36} aria-label="Copy work statement" title="Copy text" disabled={!content || !navigator.clipboard} onClick={() => navigator.clipboard.writeText(content)}><IconCopy size={16} /></ActionIcon>
            <Group gap="xs">
              <Button size="sm" variant="default" disabled={Boolean(pendingAction)} onClick={() => setEditorAction(null)}>Cancel</Button>
              <Button size="sm" loading={pendingAction === key(editorAction)} disabled={!content || disabled || Boolean(pendingAction)} onClick={() => onAction({ action: editorAction, milestoneIndex: milestone.index, content })}>{CONTENT_ACTIONS[editorAction]}</Button>
            </Group>
          </Group>
        </Stack>
      </Modal>
    </Card>
  )
}
