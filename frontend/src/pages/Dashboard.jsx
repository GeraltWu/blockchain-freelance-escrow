import { ActionIcon, Alert, Anchor, Button, Card, Group, SimpleGrid, Skeleton, Stack, Text, Title, UnstyledButton } from '@mantine/core'
import { IconChevronRight, IconRefresh } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getProjects } from '../api/projects.js'
import { getActivity } from '../api/activity.js'
import { ActivityItem } from '../components/ActivityItem.jsx'
import { Mono } from '../components/Mono.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { formatEth } from '../utils/format.js'

const STATUSES = [
  ['CREATED', 'Created', 'gray'], ['ACCEPTED', 'Accepted', 'cyan'],
  ['FUNDED', 'Funded', 'blue'], ['COMPLETED', 'Completed', 'green'],
  ['CANCELLED', 'Cancelled', 'gray'],
]

function StatusChart({ counts, total }) {
  if (!total) return <Text size="sm" c="dimmed">Project statuses will appear here once a project is created.</Text>

  return <Stack gap={8} role="img" aria-label={'Status distribution for ' + total + ' projects: ' + STATUSES.map(([key, label]) => label + ' ' + counts[key]).join(', ')}>
    {STATUSES.map(([key, label, color]) => <Group key={key} gap="xs" wrap="nowrap">
      <Text size="xs" w={76}>{label}</Text>
      <div className="chart-track" aria-hidden="true"><div className="chart-fill" style={{ width: (counts[key] * 100 / total) + '%', background: 'var(--mantine-color-' + color + '-6)' }} /></div>
      <Mono size="xs" ta="right" w={24}>{counts[key]}</Mono>
    </Group>)}
  </Stack>
}

function FundsChart({ summary }) {
  const funded = BigInt(summary.fundedWei)
  const locked = BigInt(summary.unresolvedWei)
  const lockedPercent = funded ? Number(locked * 10000n / funded) / 100 : 0

  return <Stack gap={6} className="dashboard-funds">
    <SimpleGrid cols={2} spacing="xs">
      <Stack gap={2}><Text size="xs" c="dimmed">Total funded</Text><Mono size="sm">{formatEth(summary.fundedWei)} ETH</Mono></Stack>
      <Stack gap={2}><Text size="xs" c="dimmed">Allocated</Text><Mono size="sm">{formatEth(summary.allocatedWei)} ETH</Mono></Stack>
    </SimpleGrid>
    <div className="chart-track dashboard-funds-track" role="img" aria-label={formatEth(summary.unresolvedWei) + ' ETH unresolved, ' + formatEth(summary.allocatedWei) + ' ETH allocated'}>
      {funded > 0n && <><div style={{ width: lockedPercent + '%', background: 'var(--mantine-color-blue-6)' }} /><div style={{ width: (100 - lockedPercent) + '%', background: 'var(--mantine-color-green-6)' }} /></>}
    </div>
    <Group gap="md">
      <Group gap={4}><span className="chart-legend-dot" style={{ background: 'var(--mantine-color-blue-6)' }} /><Text size="xs" c="dimmed">Unresolved</Text></Group>
      <Group gap={4}><span className="chart-legend-dot" style={{ background: 'var(--mantine-color-green-6)' }} /><Text size="xs" c="dimmed">Allocated</Text></Group>
    </Group>
    <Text size="xs" c="dimmed">{funded === 0n ? 'No escrow deposits yet.' : 'Allocated includes credit awaiting withdrawal.'}</Text>
  </Stack>
}

function Overview({ summary }) {
  const active = summary.projectStatuses.CREATED + summary.projectStatuses.ACCEPTED + summary.projectStatuses.FUNDED

  return <Card withBorder p="sm">
    <SimpleGrid cols={2} spacing="sm">
      <Stack gap={2}>
        <Text size="xs" c="dimmed">Projects</Text>
        <Mono fz={28} lh={1.2} fw={700}>{summary.projectCount}</Mono>
        <Text size="xs" c="dimmed">{active} active</Text>
      </Stack>
      <Stack gap={2}>
        <Text size="xs" c="dimmed">Unresolved escrow</Text>
        <Mono fz={24} lh={1.4} fw={700} className="dashboard-metric-value">{formatEth(summary.unresolvedWei)}<Text component="span" size="xs" fw={500} c="dimmed"> ETH</Text></Mono>
        <Text size="xs" c="dimmed">Awaiting settlement</Text>
      </Stack>
    </SimpleGrid>
    <FundsChart summary={summary} />
  </Card>
}

export function Dashboard() {
  const [result, setResult] = useState({ loading: true, data: null, error: null })
  const [activity, setActivity] = useState({ loading: true, data: null, error: null })
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    getProjects({ page: 1, pageSize: 3, refresh: refreshKey > 0 ? 1 : undefined })
      .then((data) => { if (!cancelled) setResult({ loading: false, data, error: null }) })
      .catch((error) => { if (!cancelled) setResult((previous) => ({ ...previous, loading: false, error })) })
    return () => { cancelled = true }
  }, [refreshKey])

  useEffect(() => {
    let cancelled = false
    getActivity({ pageSize: 3, refresh: refreshKey > 0 })
      .then((data) => { if (!cancelled) setActivity({ loading: false, data, error: null }) })
      .catch((error) => { if (!cancelled) setActivity((previous) => ({ ...previous, loading: false, error })) })
    return () => { cancelled = true }
  }, [refreshKey])

  const { loading, data, error } = result
  const summary = data?.summary
  function refresh() {
    setResult((previous) => ({ ...previous, loading: true, error: null }))
    setActivity((previous) => ({ ...previous, loading: true, error: null }))
    setRefreshKey((key) => key + 1)
  }

  return (
    <Stack gap="md">
      <Stack gap={4}>
        <Title order={1} size="h2">Overview</Title>
        <Text size="sm" c="dimmed">All projects and escrow on Sepolia.</Text>
      </Stack>
      <Group justify="space-between" gap="xs" wrap="nowrap">
        <Group gap="xs" wrap="nowrap">
          <Button component={Link} to="/create" size="sm">Create</Button>
          <Button component={Link} to="/projects" variant="default" size="sm">Projects</Button>
        </Group>
        <ActionIcon variant="light" size={36} loading={loading || activity.loading} aria-label="Refresh" title="Refresh" onClick={refresh}><IconRefresh size={18} /></ActionIcon>
      </Group>

      {error && <Alert color="red" title={data ? 'Could not refresh projects' : 'Projects unavailable'}>
        {error.response?.data?.error?.message || error.message}{data && ' Showing the previous result.'}
      </Alert>}
      {data?.stale && <Alert color="yellow">Showing saved projects through block {data.readBlock}. Refresh again shortly for the latest data.</Alert>}
      {summary ? <Overview summary={summary} /> : loading && <Skeleton height={218} radius="md" />}

      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md" style={{ alignItems: 'start' }}>
        <Card withBorder p="sm">
          <Stack gap="xs">
            <Group justify="space-between" gap="xs" wrap="nowrap">
              <Title order={2} size="h4">Recent projects</Title>
              <Anchor component={Link} to="/projects" size="xs">View all</Anchor>
            </Group>
            {data ? data.items.length ? <Stack gap={0}>
              {data.items.map((project) => (
                <UnstyledButton key={project.projectId} component={Link} to={'/projects/' + project.projectId} className="dashboard-project-row project-card">
                  <Stack gap={6}>
                    <Group justify="space-between" wrap="nowrap" gap="xs">
                      <Text fw={600} size="sm" lineClamp={1} title={project.title || 'Project #' + project.projectId} style={{ minWidth: 0 }}>{project.title || 'Project #' + project.projectId}</Text>
                      <IconChevronRight size={15} className="dashboard-row-chevron" aria-hidden="true" />
                    </Group>
                    <Group justify="space-between" gap="xs" wrap="nowrap">
                      <Group gap={6} wrap="nowrap"><Mono size="sm">{formatEth(project.totalWei)} ETH</Mono><Text size="xs" c="dimmed">#{project.projectId}</Text></Group>
                      <StatusBadge status={project.status} size="xs" />
                    </Group>
                  </Stack>
                </UnstyledButton>
              ))}
            </Stack> : <Stack gap="xs" py="sm" align="flex-start">
              <Text size="sm" fw={500}>No projects yet</Text>
              <Text size="xs" c="dimmed">Create a project to agree on milestones and payments.</Text>
              <Button component={Link} to="/create" variant="default" size="sm">Create project</Button>
            </Stack> : loading ? <Stack gap="xs"><Skeleton height={64} /><Skeleton height={64} /></Stack> : <Text size="sm" c="dimmed">Projects could not be loaded. Try refreshing.</Text>}
          </Stack>
        </Card>

        <Card withBorder p="sm">
          <Stack gap="sm">
            <Title order={2} size="h4">Project status</Title>
            {summary ? <StatusChart counts={summary.projectStatuses} total={summary.projectCount} /> : loading ? <Skeleton height={132} /> : <Text size="sm" c="dimmed">Status data is unavailable.</Text>}
          </Stack>
        </Card>
      </SimpleGrid>
      {summary && <Text size="xs" c="dimmed">Overview and project status · Sepolia block {summary.readBlock}</Text>}

      <Card withBorder p="sm">
        <Stack gap="xs">
          <Group justify="space-between" gap="xs" wrap="nowrap">
            <Title order={2} size="h4">Recent activity</Title>
            <Anchor component={Link} to="/activity" size="xs">View all</Anchor>
          </Group>
          {activity.error && <Alert color="red" title={activity.data ? 'Could not refresh activity' : 'Activity unavailable'}>{activity.error.response?.data?.error?.message || activity.error.message}{activity.data && ' Showing the previous result.'}</Alert>}
          {activity.data ? activity.data.items.length ? <Stack gap={0}>
            {activity.data.items.map((item) => <ActivityItem key={item.txHash + '-' + item.logIndex} item={item} compact />)}
          </Stack> : <Text size="sm" c="dimmed" py="xs">No transactions yet. Activity appears as projects progress.</Text> : activity.loading ? <Stack gap="xs"><Skeleton height={64} /><Skeleton height={64} /></Stack> : null}
          {activity.data?.stale && <Alert color="yellow">Showing saved activity while the history RPC is unavailable.</Alert>}
          {activity.data && <Text size="xs" c="dimmed">Activity saved through block {activity.data.readBlock}.</Text>}
        </Stack>
      </Card>
    </Stack>
  )
}
