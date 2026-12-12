import { Anchor, Card, Group, Stack, Text } from '@mantine/core'
import { IconExternalLink } from '@tabler/icons-react'
import { Link } from 'react-router-dom'
import { formatEth } from '../utils/format.js'
import { Mono } from './Mono.jsx'
import { HashText } from './HashText.jsx'
import { AddressText } from './AddressText.jsx'
import { blockExplorerUrl, TARGET_CHAIN_ID } from '../web3/wallet.js'

const LABELS = {
  ProjectCreated: 'Project created', ProjectAccepted: 'Project accepted',
  ProjectCancelled: 'Project cancelled', ProjectFunded: 'Escrow funded',
  MilestoneSubmitted: 'Work submitted', RevisionRequested: 'Revision requested',
  MilestoneResubmitted: 'Work resubmitted', MilestoneApproved: 'Milestone approved',
  MilestoneRefunded: 'Milestone refunded', Withdrawal: 'Credit withdrawn',
  DisputeOpened: 'Dispute opened', EvidenceSubmitted: 'Evidence submitted',
  DisputeResolved: 'Dispute resolved',
  DisputeTimedOut: 'Arbitration timed out',
}

export function ActivityItem({ item, compact = false }) {
  const amountWei = item.amountWei ?? item.totalWei
  const timestamp = new Date(item.timestamp * 1000)

  return (
    <Card withBorder={!compact} p={compact ? 'xs' : 'sm'} radius={compact ? 0 : undefined} bg={compact ? 'transparent' : undefined} className={compact ? 'dashboard-list-row' : undefined}>
      <Stack gap={6}>
        <Group justify="space-between" align="baseline" gap={4}>
          <Text fw={600} size="sm" style={{ overflowWrap: 'anywhere' }}>{LABELS[item.event] || item.event}</Text>
          {amountWei != null && <Mono size="sm" fw={700}>{formatEth(amountWei)} ETH</Mono>}
        </Group>
        <Group gap="xs" wrap="wrap">
          {item.projectId != null && <Anchor component={Link} to={`/projects/${item.projectId}`} size={compact ? 'xs' : 'sm'}>Project #{item.projectId}</Anchor>}
          {item.milestoneIndex != null && <Text size="xs" c="dimmed">Milestone {item.milestoneIndex + 1}</Text>}
          {item.caseId != null && <Text size="xs" c="dimmed">Case #{item.caseId}</Text>}
        </Group>
        {item.event === 'DisputeResolved' && <Text size="sm">{item.payFreelancer ? 'Freelancer credited' : 'Client credited'}</Text>}
        {item.event === 'DisputeTimedOut' && <Text size="sm" style={{ overflowWrap: 'anywhere' }}>Client {formatEth(item.clientWei)} ETH · Freelancer {formatEth(item.freelancerWei)} ETH</Text>}
        <Group justify="space-between" gap={4}>
          <Text component="time" dateTime={timestamp.toISOString()} size="xs" c="dimmed" title={timestamp.toLocaleString()}>{compact ? timestamp.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : timestamp.toLocaleString()}</Text>
          <Anchor size="xs" className={compact ? 'dashboard-transaction-link' : undefined} href={`${blockExplorerUrl(TARGET_CHAIN_ID)}/tx/${item.txHash}`} target="_blank" rel="noreferrer" title="View transaction on Etherscan" aria-label={`View ${LABELS[item.event] || item.event} transaction on Etherscan`}>
            <Group component="span" gap={4} wrap="nowrap">{!compact && 'View transaction'}<IconExternalLink size={compact ? 16 : 13} aria-hidden="true" /></Group>
          </Anchor>
        </Group>
        {!compact && (
          <details className="activity-details">
            <summary>Event details</summary>
            <Stack gap={4} p="xs">
              <Text size="xs">Contract: {item.contract} · Block: {item.blockNumber}</Text>
              <Group gap="xs" wrap="nowrap"><Text size="xs">Sender</Text><AddressText address={item.from} chainId={TARGET_CHAIN_ID} size="xs" /></Group>
              <Group gap="xs" wrap="nowrap"><Text size="xs">Transaction</Text><HashText value={item.txHash} label="transaction hash" /></Group>
              {Object.entries(item).filter(([key]) => !['event', 'contract', 'timestamp', 'blockNumber', 'txHash', 'from'].includes(key)).map(([key, value]) => (
                typeof value === 'string' && /^0x[0-9a-fA-F]{64}$/.test(value)
                  ? <Group key={key} gap="xs" wrap="nowrap"><Text size="xs">{key}</Text><HashText value={value} label={key} /></Group>
                  : <Text key={key} size="xs" style={{ overflowWrap: 'anywhere' }}>{key}: {String(value)}</Text>
              ))}
            </Stack>
          </details>
        )}
      </Stack>
    </Card>
  )
}
