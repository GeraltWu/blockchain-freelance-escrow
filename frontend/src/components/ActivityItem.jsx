import { Anchor, Badge, Card, Group, Stack, Text } from '@mantine/core'
import { Link } from 'react-router-dom'
import { formatEth, shortenAddress } from '../utils/format.js'
import { blockExplorerUrl, TARGET_CHAIN_ID } from '../web3/wallet.js'

const LABELS = {
  ProjectCreated: 'Project created', ProjectAccepted: 'Project accepted',
  ProjectCancelled: 'Project cancelled', ProjectFunded: 'Escrow funded',
  MilestoneSubmitted: 'Work submitted', RevisionRequested: 'Revision requested',
  MilestoneResubmitted: 'Work resubmitted', MilestoneApproved: 'Milestone approved',
  MilestoneRefunded: 'Milestone refunded', Withdrawal: 'Credit withdrawn',
  DisputeOpened: 'Dispute opened', EvidenceSubmitted: 'Evidence submitted',
  DisputeResolved: 'Dispute resolved',
}

export function ActivityItem({ item, compact = false }) {
  return (
    <Card withBorder p="sm">
      <Stack gap={6}>
        <Group justify="space-between" align="flex-start" gap="xs">
          <div>
            <Text fw={600}>{LABELS[item.event] || item.event}</Text>
            <Text size="xs" c="dimmed">{new Date(item.timestamp * 1000).toLocaleString()} · block {item.blockNumber}</Text>
          </div>
          <Badge variant="light" size="sm">{item.contract}</Badge>
        </Group>
        <Group gap="xs" wrap="wrap">
          {item.projectId != null && <Anchor component={Link} to={`/projects/${item.projectId}`} size="sm">Project #{item.projectId}</Anchor>}
          {item.milestoneIndex != null && <Text size="sm">Milestone {item.milestoneIndex + 1}</Text>}
          {item.caseId != null && <Text size="sm">Case #{item.caseId}</Text>}
          {item.amountWei != null && <Text size="sm">{formatEth(item.amountWei)} ETH</Text>}
          {item.totalWei != null && <Text size="sm">{formatEth(item.totalWei)} ETH</Text>}
          {item.event === 'DisputeResolved' && <Text size="sm">{item.payFreelancer ? 'Freelancer credited' : 'Client credited'}</Text>}
        </Group>
        {!compact && <>
          <Text size="xs" c="dimmed">Sent by {shortenAddress(item.from)} · transaction {shortenAddress(item.txHash, 10, 8)}</Text>
          <details>
            <summary>Event log details</summary>
            <Text size="xs" style={{ overflowWrap: 'anywhere' }}>
              {Object.entries(item).filter(([key]) => !['event', 'contract', 'timestamp', 'blockNumber', 'transactionIndex', 'logIndex', 'txHash', 'from'].includes(key)).map(([key, value]) => `${key}: ${value}`).join(' · ')}
            </Text>
          </details>
        </>}
        <Anchor size="xs" href={`${blockExplorerUrl(TARGET_CHAIN_ID)}/tx/${item.txHash}`} target="_blank" rel="noreferrer">View transaction on Etherscan</Anchor>
      </Stack>
    </Card>
  )
}
