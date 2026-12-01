import { api } from './client.js'

export async function getProjects(params) {
  const { data } = await api.get('/projects', { params })
  return data
}

export async function getProjectById(projectId) {
  const { data } = await api.get(`/projects/${projectId}`)
  return data
}
