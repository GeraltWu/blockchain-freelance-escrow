import { Contract, getAddress, keccak256, toUtf8Bytes } from 'ethers'
import managerAbi from './abi/DisputeManager.json'
import coreAbi from './abi/EscrowCore.json'
import { coreAddress } from './escrow.js'
import { TARGET_CHAIN_ID } from './wallet.js'

export function managerAddress() {
  const configured = import.meta.env.VITE_MANAGER_ADDRESS
  if (!configured) return null
  try { return getAddress(configured) } catch { return null }
}

export async function getDispute(provider, projectId, milestoneIndex, client, freelancer) {
  const core = coreAddress()
  const manager = managerAddress()
  if (!core || !manager) throw new Error('Dispute contracts are not configured yet')
  if (Number((await provider.getNetwork()).chainId) !== TARGET_CHAIN_ID) throw new Error('Switch to Sepolia to view dispute details')
  const coreContract = new Contract(core, coreAbi, provider)
  const caseId = await coreContract.caseIdOf(projectId, milestoneIndex)
  if (caseId === 0n) return null
  const managerContract = new Contract(manager, managerAbi, provider)
  const [caseData, clientCount, freelancerCount] = await Promise.all([
    managerContract.getCase(caseId),
    managerContract.evidenceCount(caseId, client),
    managerContract.evidenceCount(caseId, freelancer),
  ])
  const [clientHashes, freelancerHashes] = await Promise.all([
    Promise.all(Array.from({ length: Number(clientCount) }, (_, index) => managerContract.evidenceHashAt(caseId, client, index))),
    Promise.all(Array.from({ length: Number(freelancerCount) }, (_, index) => managerContract.evidenceHashAt(caseId, freelancer, index))),
  ])
  return {
    caseId: caseId.toString(),
    status: Number(caseData.status) === 0 ? 'OPEN' : 'RESOLVED',
    openedBy: caseData.openedBy,
    openedAt: Number(caseData.openedAt),
    evidenceDeadline: Number(caseData.evidenceDeadline),
    payFreelancer: caseData.payFreelancer,
    clientHashes,
    freelancerHashes,
  }
}

export async function sendDisputeAction({ signer, caseId, action, content, onSubmitted }) {
  const address = managerAddress()
  if (!address) throw new Error('DisputeManager is not configured yet')
  if (Number((await signer.provider.getNetwork()).chainId) !== TARGET_CHAIN_ID) throw new Error('Switch to Sepolia before sending a transaction')
  const manager = new Contract(address, managerAbi, signer)
  let transaction
  if (action === 'evidence') {
    if (!content || content.length > 1000) throw new Error('Enter 1–1000 characters of evidence')
    transaction = await manager.submitEvidence(caseId, keccak256(toUtf8Bytes(content)))
  } else if (action === 'payFreelancer') transaction = await manager.resolveDispute(caseId, true)
  else if (action === 'refundClient') transaction = await manager.resolveDispute(caseId, false)
  else throw new Error('Unknown dispute action')
  onSubmitted?.(transaction.hash)
  const receipt = await transaction.wait()
  if (!receipt || receipt.status !== 1) throw new Error('The transaction was not confirmed')
  return { hash: receipt.hash, blockNumber: receipt.blockNumber }
}
