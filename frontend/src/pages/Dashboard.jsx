import { Alert, Button, Card, Group, SimpleGrid, Skeleton, Stack, Text, Title } from '@mantine/core'
import { IconArrowRight, IconRefresh } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getProjects } from '../api/projects.js'
import { getActivity } from '../api/activity.js'
import { ActivityItem } from '../components/ActivityItem.jsx'
import { Mono } from '../components/Mono.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { formatEth } from '../utils/format.js'

const STATUSES = [
  ['CREATED', 'Created', 'blue'], ['ACCEPTED', 'Accepted', 'cyan'],
  ['FUNDED', 'Funded', 'violet'], ['COMPLETED', 'Completed', 'green'],
  ['CANCELLED', 'Cancelled', 'gray'],
]

function StatusChart({ counts, total }) {
  return <Stack gap="xs" role="img" aria-label={`Project status chart for ${total} projects`}>
    {STATUSES.map(([key, label, color]) => <Group key={key} gap="xs" wrap="nowrap">
      <Text size="xs" w={76}>{label}</Text>
      <div className="chart-track" aria-hidden="true"><div className="chart-fill" style={{ width: `${total ? counts[key] * 100 / total : 0}%`, background: `var(--mantine-color-${color}-6)` }} /></div>
      <Text size="xs" ta="right" w={22}>{counts[key]}</Text>
    </Group>)}
  </Stack>
}

function FundsChart({ summary }) {
  const funded = BigInt(summary.fundedWei)
  const locked = BigInt(summary.unresolvedWei)
  const lockedPercent = funded ? Number(locked * 10000n / funded) / 100 : 0
  return <Stack gap="xs">
    <Text size="xs" c="dimmed">Share of funded escrow allocated to recipients</Text>
      <div className="chart-track" style={{ height: 18 }} role="img" aria-label={`${formatEth(summary.unresolvedWei)} ETH unresolved, ${formatEth(summary.allocatedWei)} ETH allocated`}>
      {funded > 0n && <><div className="chart-fill" style={{ width: `${lockedPercent}%`, background: 'var(--mantine-color-blue-6)' }} /><div className="chart-fill" style={{ width: `${100 - lockedPercent}%`, background: 'var(--mantine-color-green-6)' }} /></>}
    </div>
    <Group justify="space-between" gap="xs"><Text size="xs">Unresolved: {formatEth(summary.unresolvedWei)} ETH</Text><Text size="xs">Allocated: {formatEth(summary.allocatedWei)} ETH</Text></Group>
    <Text size="xs" c="dimmed">Total funded: {formatEth(summary.fundedWei)} ETH. Allocated includes credit awaiting withdrawal.</Text>
  </Stack>
}

export function Dashboard() {
  const [result, setResult] = useState({ loading: true, data: null, error: null })
  const [summary, setSummary] = useState({ loading: true, data: null, error: null })
  const [activity, setActivity] = useState({ loading: true, data: null, error: null })
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    getProjects({ page: 1, pageSize: 3, refresh: refreshKey > 0 ? 1 : undefined })
      .then((data) => { if (!cancelled) { setResult({ loading: false, data, error: null }); setSummary({ loading: false, data: data.summary, error: null }) } })
      .catch((error) => { if (!cancelled) { setResult({ loading: false, data: null, error }); setSummary({ loading: false, data: null, error }) } })
    return () => { cancelled = true }
  }, [refreshKey])

  useEffect(() => {
    let cancelled = false
    getActivity({ pageSize: 3, refresh: refreshKey > 0 })
      .then((data) => { if (!cancelled) setActivity({ loading: false, data, error: null }) })
      .catch((error) => { if (!cancelled) setActivity({ loading: false, data: null, error }) })
    return () => { cancelled = true }
  }, [refreshKey])

  const { loading, data, error } = result
  function refresh() {
    setResult({ loading: true, data: null, error: null })
    setSummary({ loading: true, data: null, error: null })
    setActivity({ loading: true, data: null, error: null })
    setRefreshKey((key) => key + 1)
  }
  return (
    <Stack gap="md">
      <div>
        <Text size="xs" fw={700} c="blue" tt="uppercase">Freelance escrow</Text>
        <Title order={1}>Milestone payments, with clear decisions</Title>
        <Text size="sm" c="dimmed" mt="xs">
          Browse projects and follow each milestone using current Sepolia contract state.
        </Text>
      </div>
      <Group gap="sm">
        <Button component={Link} to="/create" w="fit-content">Create project</Button>
        <Button component={Link} to="/projects" variant="light" rightSection={<IconArrowRight size={16} />} w="fit-content">Browse projects</Button>
        <Button variant="light" leftSection={<IconRefresh size={16} />} onClick={refresh}>Refresh</Button>
      </Group>

      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
        <Card withBorder p="sm"><Stack gap="xs">
          <Title order={2} size="h4">Project status</Title>
          {summary.loading ? <Skeleton height={150} /> : summary.error ? <Alert color="red">{summary.error.response?.data?.error?.message || summary.error.message}</Alert> : <StatusChart counts={summary.data.projectStatuses} total={summary.data.projectCount} />}
        </Stack></Card>
        <Card withBorder p="sm"><Stack gap="xs">
          <Title order={2} size="h4">Escrow allocation</Title>
          {summary.loading ? <Skeleton height={110} /> : summary.error ? <Alert color="red">{summary.error.response?.data?.error?.message || summary.error.message}</Alert> : <FundsChart summary={summary.data} />}
        </Stack></Card>
      </SimpleGrid>
      {summary.data && <Text size="xs" c="dimmed">Charts reflect Sepolia state at block {summary.data.readBlock}.</Text>}
      {data?.stale && <Alert color="yellow">The RPC is unavailable. Showing saved projects and charts through block {data.readBlock}.</Alert>}

      {error && (
        <Alert color="red" title="Projects are unavailable">
          {error.response?.data?.error?.message || error.message}
        </Alert>
      )}
      {loading ? (
        <Stack gap="sm"><Skeleton height={56} /><Skeleton height={96} /><Skeleton height={96} /></Stack>
      ) : data && (
        <Stack gap="xs">
          <Card withBorder p="sm">
            <Text size="xs" c="dimmed">Projects on Sepolia</Text>
            <Text size="xl" fw={700}>{data.total}</Text>
            <Text size="xs" c="dimmed">Read from block {data.readBlock}</Text>
          </Card>
          <Title order={2} size="h3">Recent projects</Title>
          {data.items.length === 0 ? (
            <Text size="sm" c="dimmed">No projects yet. Create one to get started.</Text>
          ) : data.items.map((project) => (
            <Card key={project.projectId} component={Link} to={`/projects/${project.projectId}`} withBorder p="sm" className="project-card">
              <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
                <Stack gap={4} style={{ minWidth: 0 }}>
                  <Text fw={600} lineClamp={1}>{project.title || `Project #${project.projectId}`}</Text>
                  <Mono size="sm">{formatEth(project.totalWei)} ETH</Mono>
                </Stack>
                <StatusBadge status={project.status} size="sm" />
              </Group>
            </Card>
          ))}
        </Stack>
      )}
      <Stack gap="xs">
        <Group justify="space-between"><Title order={2} size="h3">Recent transactions and events</Title><Button component={Link} to="/activity" variant="light" size="sm">Full history</Button></Group>
        {activity.loading ? <Skeleton height={110} /> : activity.error ? <Alert color="red">{activity.error.response?.data?.error?.message || activity.error.message}</Alert> : activity.data.items.length ? activity.data.items.map((item) => <ActivityItem key={`${item.txHash}-${item.logIndex}`} item={item} compact />) : <Text size="sm" c="dimmed">No transactions yet.</Text>}
        {activity.data?.stale && <Alert color="yellow">Showing saved activity while the history RPC is unavailable.</Alert>}
        {activity.data && <Text size="xs" c="dimmed">Saved through Sepolia block {activity.data.readBlock}.</Text>}
      </Stack>
    </Stack>
  )
}
