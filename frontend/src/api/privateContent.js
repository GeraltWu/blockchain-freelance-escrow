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
  for (let attempt = 0; ; attempt += 1) {
    try {
      const { data } = await api.post('/content', payload, { timeout: 30000 })
      return data
    } catch (error) {
      const status = error.response?.status
      const temporary = [409, 429, 502, 503, 504].includes(status) ||
        (!error.response && ['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT'].includes(error.code))
      if (!temporary || attempt >= 2) throw error
      if ((await signer.getAddress()).toLowerCase() !== address.toLowerCase()) {
        throw new Error('Switch back to the submitting wallet to retry saving the original text', { cause: error })
      }
      await new Promise((resolve) => setTimeout(resolve, (attempt + 1) * 1500))
    }
  }
}

export async function getPrivateProjectData(projectId, signer, address) {
  await ensureWalletLogin(signer, address)
  const [metadata, content] = await Promise.all([
    api.get(`/projects/${projectId}/metadata`),
    api.get('/content', { params: { projectId } }),
  ])
  return { metadata: metadata.data, records: content.data.items }
}

export async function savePrivateMetadata(projectId, title, description, signer, address) {
  await ensureWalletLogin(signer, address)
  const { data } = await api.put(`/projects/${projectId}/metadata`, { title, description })
  return data
}

export async function logoutWalletSession() {
  await api.post('/auth/logout')
}
