import { ActionIcon, Alert, Anchor, Button, Group, Skeleton, Stack, Text, TextInput, Title } from '@mantine/core'
import { IconRefresh } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getActivity } from '../api/activity.js'
import { ActivityItem } from '../components/ActivityItem.jsx'
import { formatDateTime } from '../utils/format.js'

export function Activity() {
  const [params, setParams] = useSearchParams()
  const filter = params.get('projectId') || ''
  const [draft, setDraft] = useState(filter)
  const [filterError, setFilterError] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const requestVersion = useRef(0)
  const forceNext = useRef(false)
  const [state, setState] = useState({ items: [], nextBeforeId: null, loading: true, error: null, snapshot: null })

  useEffect(() => { setDraft(filter) }, [filter])
  useEffect(() => {
    const version = ++requestVersion.current
    let active = true
    setState({ items: [], nextBeforeId: null, loading: true, error: null, snapshot: null })
    const refresh = forceNext.current
    forceNext.current = false
    getActivity({ projectId: filter || undefined, refresh })
      .then((data) => { if (active && version === requestVersion.current) setState({ items: data.items, nextBeforeId: data.nextBeforeId, loading: false, error: null, snapshot: data }) })
      .catch((error) => { if (active && version === requestVersion.current) setState({ items: [], nextBeforeId: null, loading: false, error, snapshot: null }) })
    return () => { active = false }
  }, [filter, refreshKey])

  async function loadEarlier() {
    if (state.loading || state.nextBeforeId == null) return
    const version = requestVersion.current
    setState((previous) => ({ ...previous, loading: true, error: null }))
    try {
      const data = await getActivity({ projectId: filter || undefined, beforeId: state.nextBeforeId })
      if (version === requestVersion.current) setState((previous) => ({ ...previous, items: [...previous.items, ...data.items], nextBeforeId: data.nextBeforeId, loading: false, snapshot: data }))
    } catch (error) {
      if (version === requestVersion.current) setState((previous) => ({ ...previous, loading: false, error }))
    }
  }

  function applyFilter() {
    const value = draft.trim()
    if (value && (!/^\d+$/.test(value) || Number(value) < 1)) {
      setFilterError('Enter a positive project number.')
      return
    }
    setFilterError(null)
    setParams(value ? { projectId: value } : {})
  }

  function refreshHistory() {
    forceNext.current = true
    setRefreshKey((key) => key + 1)
  }

  return (
    <Stack gap="md">
      <Stack gap={4}>
        <Group justify="space-between" gap="xs" wrap="nowrap">
          <Title order={1} size="h2">Activity</Title>
          <ActionIcon variant="light" size={36} loading={state.loading} aria-label="Refresh history" title="Refresh history" onClick={refreshHistory}><IconRefresh size={18} /></ActionIcon>
        </Group>
        <Text size="sm" c="dimmed">Transaction history from Sepolia.</Text>
      </Stack>
      <form onSubmit={(event) => { event.preventDefault(); applyFilter() }}>
        <Group align="flex-end" gap="xs" wrap="nowrap">
          <TextInput label="Project number" placeholder="All projects" value={draft} onChange={(event) => setDraft(event.currentTarget.value)} error={Boolean(filterError)} aria-describedby={filterError ? 'project-filter-error' : undefined} inputMode="numeric" style={{ flex: 1, minWidth: 0 }} />
          <Button type="submit" px="sm">Apply</Button>
          {filter && <Button type="button" variant="light" px="sm" onClick={() => { setFilterError(null); setParams({}) }}>Clear</Button>}
        </Group>
        {filterError && <Text id="project-filter-error" size="xs" c="red" mt={4} role="alert">{filterError}</Text>}
      </form>
      {filter && <Anchor component={Link} to={`/projects/${filter}`} size="sm">Open project #{filter}</Anchor>}
      {state.error && <Alert color="red" title="History unavailable">{state.error.response?.data?.error?.message || state.error.message}</Alert>}
      {state.snapshot?.stale && <Alert color="yellow">The RPC is unavailable. Showing saved activity through block {state.snapshot.readBlock}.</Alert>}
      <Stack gap="xs">
        {state.items.map((item) => <ActivityItem key={`${item.txHash}-${item.logIndex}`} item={item} />)}
        {state.loading && <><Skeleton height={130} /><Skeleton height={130} /></>}
        {!state.loading && state.items.length === 0 && !state.error && <Text c="dimmed" size="sm">No matching transactions yet.</Text>}
      </Stack>
      {state.snapshot && <Text size="xs" c="dimmed">Saved through Sepolia block {state.snapshot.readBlock} · checked {formatDateTime(state.snapshot.checkedAt)}.</Text>}
      {state.nextBeforeId != null && <Button variant="light" loading={state.loading} onClick={loadEarlier}>Load older transactions</Button>}
    </Stack>
  )
}
