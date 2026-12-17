import {
  ActionIcon,
  Alert,
  Button,
  Card,
  Center,
  Group,
  Pagination,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Switch,
  Text,
  Title,
} from '@mantine/core'
import { IconAlertCircle, IconBriefcase, IconRefresh } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getProjects } from '../api/projects.js'
import { Mono } from '../components/Mono.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { useWallet } from '../hooks/useWallet.js'
import { formatEth, shortenAddress } from '../utils/format.js'

const PAGE_SIZE = 10
const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'CREATED', label: 'Created' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'FUNDED', label: 'Funded' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
]
const ROLE_OPTIONS = [
  { value: '', label: 'All roles' },
  { value: 'client', label: 'Client' },
  { value: 'freelancer', label: 'Freelancer' },
  { value: 'arbitrator', label: 'Arbitrator' },
]

function ProjectCard({ project }) {
  return (
    <Card component={Link} to={`/projects/${project.projectId}`} withBorder p="sm" className="project-card">
      <Stack gap={6}>
        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
          <Title order={3} size="h5" lineClamp={2} style={{ minWidth: 0 }}>
            {project.title || `Project #${project.projectId}`}
          </Title>
          <StatusBadge status={project.status} size="xs" />
        </Group>
        <Group justify="space-between" align="baseline" gap="xs">
          <Group gap={6} align="baseline" wrap="nowrap">
            <Text size="xs" c="dimmed">Escrow</Text>
            <Mono fw={700} size="md">{formatEth(project.totalWei)} ETH</Mono>
          </Group>
          <Text size="xs" c="dimmed">#{project.projectId}</Text>
        </Group>
        <Group gap={6} wrap="wrap">
          <Text size="xs" c="dimmed">Client {shortenAddress(project.client)}</Text>
          <Text size="xs" c="dimmed">Freelancer {shortenAddress(project.freelancer)}</Text>
        </Group>
      </Stack>
    </Card>
  )
}

export function Projects() {
  const { address } = useWallet()
  const [mineOnly, setMineOnly] = useState(false)
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [retryKey, setRetryKey] = useState(0)
  const forceNext = useRef(false)
  const [result, setResult] = useState({ loading: true, data: null, error: null })

  useEffect(() => {
    let cancelled = false
    const refresh = forceNext.current
    forceNext.current = false
    async function load() {
      setResult((previous) => ({ ...previous, loading: true, error: null }))
      try {
        const data = await getProjects({
          page,
          pageSize: PAGE_SIZE,
          address: mineOnly && address ? address : undefined,
          role: mineOnly && address && role ? role : undefined,
          status: status || undefined,
          refresh: refresh ? 1 : undefined,
        })
        if (!cancelled) setResult({ loading: false, data, error: null })
      } catch (error) {
        if (!cancelled) setResult({ loading: false, data: null, error })
      }
    }
    load()
    return () => { cancelled = true }
  }, [address, mineOnly, role, status, page, retryKey])

  const changeMineOnly = (checked) => { setMineOnly(checked); setPage(1) }
  const changeRole = (value) => { setRole(value || ''); setPage(1) }
  const changeStatus = (value) => { setStatus(value || ''); setPage(1) }
  const refreshProjects = () => { forceNext.current = true; setRetryKey((key) => key + 1) }
  const { loading, data, error } = result

  return (
    <Stack gap="md">
      <Stack gap={4}>
        <Group justify="space-between" gap="xs" wrap="nowrap">
          <Title order={1} size="h2">Projects</Title>
          <ActionIcon variant="light" size={36} loading={loading} aria-label="Refresh projects" title="Refresh projects" onClick={refreshProjects}><IconRefresh size={18} /></ActionIcon>
        </Group>
        <Text size="sm" c="dimmed">Browse current escrow projects on Sepolia.</Text>
      </Stack>

      <Stack gap="xs">
        <Switch
          label="Only my projects"
          description={address ? undefined : 'Connect a wallet to filter by your address'}
          checked={Boolean(address && mineOnly)}
          disabled={!address}
          onChange={(event) => changeMineOnly(event.currentTarget.checked)}
        />
        <SimpleGrid cols={2} spacing="xs">
          <Select
            label="Status"
            value={status}
            onChange={changeStatus}
            data={STATUS_OPTIONS}
            allowDeselect={false}
          />
          <Select
            label="My role"
            value={role}
            onChange={changeRole}
            data={ROLE_OPTIONS}
            disabled={!address || !mineOnly}
            allowDeselect={false}
          />
        </SimpleGrid>
      </Stack>

      {error && (
        <Alert color="red" icon={<IconAlertCircle size={18} />} title="Projects are unavailable">
          <Stack gap="xs">
            <Text size="sm">{error.response?.data?.error?.message || error.message}</Text>
            <ActionIcon variant="light" size={36} aria-label="Retry loading projects" title="Retry loading projects" onClick={refreshProjects}><IconRefresh size={18} /></ActionIcon>
          </Stack>
        </Alert>
      )}
      {data?.stale && <Alert color="yellow">Showing saved projects through block {data.readBlock}. Refresh again shortly for the latest data.</Alert>}

      {loading ? (
        <Stack gap="sm">{[0, 1, 2].map((item) => <Skeleton key={item} height={104} radius="md" />)}</Stack>
      ) : !error && data?.items.length === 0 ? (
        <Center py={64}>
          <Stack align="center" gap="xs" maw={320}>
            <IconBriefcase size={36} stroke={1.25} />
            <Title order={3} size="h4" ta="center">
              {mineOnly || status ? 'No projects match these filters' : 'No projects yet'}
            </Title>
            <Text size="sm" c="dimmed" ta="center">
              {mineOnly || status ? 'Try another status or role.' : 'Create a project to get started.'}
            </Text>
            <Text size="xs" c="dimmed">Read from Sepolia block {data.readBlock}</Text>
            {!mineOnly && !status && <Button component={Link} to="/create" variant="light" mt="xs">Create project</Button>}
          </Stack>
        </Center>
      ) : !error && data ? (
        <>
          <SimpleGrid cols={{ base: 1, md: 2 }} spacing="sm">
            {data.items.map((project) => <ProjectCard key={project.projectId} project={project} />)}
          </SimpleGrid>
          <Group justify="space-between" align="center" gap="sm" wrap="wrap">
            <Text size="xs" c="dimmed">{data.total} project{data.total === 1 ? '' : 's'}</Text>
            <Text size="xs" c="dimmed">Read from Sepolia block {data.readBlock}</Text>
            {data.total > PAGE_SIZE && (
              <Pagination value={page} onChange={setPage} total={Math.ceil(data.total / PAGE_SIZE)} siblings={0} boundaries={1} />
            )}
          </Group>
        </>
      ) : null}
    </Stack>
  )
}
