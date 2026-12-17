import { api } from './client.js'
import { sharePublicRead } from './publicReads.js'

export function getProjects(params = {}) {
  const query = Object.entries(params).filter(([, value]) => value != null).sort(([a], [b]) => a.localeCompare(b))
  return sharePublicRead(`projects:${JSON.stringify(query)}`, async () => {
    const { data } = await api.get('/projects', { params })
    return data
  })
}

export function getProjectById(projectId) {
  return sharePublicRead(`project:${projectId}`, async () => {
    const { data } = await api.get(`/projects/${projectId}`)
    return data
  })
}
