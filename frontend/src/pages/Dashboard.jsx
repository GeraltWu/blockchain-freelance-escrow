import { Alert, Button, Card, Group, Skeleton, Stack, Text, Title } from '@mantine/core'
import { IconArrowRight } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getProjects } from '../api/projects.js'
import { Mono } from '../components/Mono.jsx'
import { StatusBadge } from '../components/StatusBadge.jsx'
import { formatEth } from '../utils/format.js'

export function Dashboard() {
  const [result, setResult] = useState({ loading: true, data: null, error: null })

  useEffect(() => {
    let cancelled = false
    getProjects({ page: 1, pageSize: 3 })
      .then((data) => { if (!cancelled) setResult({ loading: false, data, error: null }) })
      .catch((error) => { if (!cancelled) setResult({ loading: false, data: null, error }) })
    return () => { cancelled = true }
  }, [])

  const { loading, data, error } = result
  return (
    <Stack gap="lg">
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
      </Group>

      {error && (
        <Alert color="red" title="Projects are unavailable">
          {error.response?.data?.error?.message || error.message}
        </Alert>
      )}
      {loading ? (
        <Stack gap="sm"><Skeleton height={56} /><Skeleton height={96} /><Skeleton height={96} /></Stack>
      ) : data && (
        <Stack gap="sm">
          <Card withBorder p="md">
            <Text size="xs" c="dimmed">Projects on Sepolia</Text>
            <Text size="xl" fw={700}>{data.total}</Text>
            <Text size="xs" c="dimmed">Read from block {data.readBlock}</Text>
          </Card>
          <Title order={2} size="h3">Recent projects</Title>
          {data.items.length === 0 ? (
            <Text size="sm" c="dimmed">No projects yet. Create one to get started.</Text>
          ) : data.items.map((project) => (
            <Card key={project.projectId} component={Link} to={`/projects/${project.projectId}`} withBorder p="md" className="project-card">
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
    </Stack>
  )
}
