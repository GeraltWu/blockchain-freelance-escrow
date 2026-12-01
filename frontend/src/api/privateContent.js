import { api } from './client.js'

export async function ensureWalletLogin(signer, address) {
  if (!signer || (await signer.getAddress()).toLowerCase() !== address.toLowerCase()) {
    throw new Error('Connect the wallet that owns this project role')
  }
  const { data: current } = await api.get('/auth/me')
  if (current.address?.toLowerCase() === address.toLowerCase()) return
  const { data: challenge } = await api.get('/auth/challenge', { params: { address } })
  const signature = await signer.signMessage(challenge.message)
  await api.post('/auth/verify', { signature }, { timeout: 30000 })
}

export async function getPrivateContent(projectId, signer, address) {
  await ensureWalletLogin(signer, address)
  const { data } = await api.get('/content', { params: { projectId } })
  return data.items
}

export async function savePrivateContent(payload, signer, address) {
  await ensureWalletLogin(signer, address)
  const { data } = await api.post('/content', payload, { timeout: 30000 })
  return data
}

export async function getPrivateMetadata(projectId, signer, address) {
  await ensureWalletLogin(signer, address)
  const { data } = await api.get(`/projects/${projectId}/metadata`)
  return data
}

export async function savePrivateMetadata(projectId, title, description, signer, address) {
  await ensureWalletLogin(signer, address)
  const { data } = await api.put(`/projects/${projectId}/metadata`, { title, description })
  return data
}

export async function logoutWalletSession() {
  await api.post('/auth/logout')
}
