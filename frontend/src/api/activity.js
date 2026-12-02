import { api } from './client.js'

export async function getActivity({ projectId, beforeId, pageSize, refresh } = {}) {
  const { data } = await api.get('/transactions', {
    params: { projectId, beforeId, pageSize, refresh: refresh ? 1 : undefined }, timeout: 45000,
  })
  return data
}

