import { Contract, getAddress, keccak256, toUtf8Bytes } from 'ethers'
import managerAbi from './abi/DisputeManager.json'
import coreAbi from './abi/EscrowCore.json'
import { coreAddress } from './escrow.js'
import { TARGET_CHAIN_ID } from './wallet.js'
import { estimateContractGas } from './gas.js'

export function managerAddress() {
  const configured = import.meta.env.VITE_MANAGER_ADDRESS
  if (!configured) return null
  try { return getAddress(configured) } catch { return null }
}

export function estimateDisputeActionGas({ signer, caseId, action, content }) {
  const address = managerAddress()
  if (!address) throw new Error('DisputeManager address is missing')
  if (action === 'evidence') return estimateContractGas(signer, address, managerAbi, 'submitEvidence', [caseId, keccak256(toUtf8Bytes(content))])
  if (action === 'payFreelancer' || action === 'refundClient') {
    return estimateContractGas(signer, address, managerAbi, 'resolveDispute', [caseId, action === 'payFreelancer'])
  }
  if (action === 'timeoutSplit') return estimateContractGas(signer, address, managerAbi, 'resolveTimedOutDispute', [caseId])
  throw new Error('Unknown dispute action')
}

export async function getArbitrationTimeout(provider) {
  const address = managerAddress()
  if (!address || !provider) return null
  try {
    const manager = new Contract(address, managerAbi, provider)
    const [seconds, linkedCore] = await Promise.all([manager.ARBITRATION_TIMEOUT(), manager.core()])
    return linkedCore.toLowerCase() === coreAddress()?.toLowerCase() ? Number(seconds) : null
  } catch {
    return null // Older deployed contracts do not have the timeout function.
  }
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
  const [caseData, clientCount, freelancerCount, timeoutSeconds] = await Promise.all([
    managerContract.getCase(caseId),
    managerContract.evidenceCount(caseId, client),
    managerContract.evidenceCount(caseId, freelancer),
    getArbitrationTimeout(provider),
  ])
  const [clientHashes, freelancerHashes] = await Promise.all([
    Promise.all(Array.from({ length: Number(clientCount) }, (_, index) => managerContract.evidenceHashAt(caseId, client, index))),
    Promise.all(Array.from({ length: Number(freelancerCount) }, (_, index) => managerContract.evidenceHashAt(caseId, freelancer, index))),
  ])
  return {
    caseId: caseId.toString(),
    status: ['OPEN', 'RESOLVED', 'TIMED_OUT'][Number(caseData.status)] ?? 'UNKNOWN',
    openedBy: caseData.openedBy,
    openedAt: Number(caseData.openedAt),
    evidenceDeadline: Number(caseData.evidenceDeadline),
    timeoutDeadline: timeoutSeconds == null ? null : Number(caseData.evidenceDeadline) + timeoutSeconds,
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
  else if (action === 'timeoutSplit') transaction = await manager.resolveTimedOutDispute(caseId)
  else throw new Error('Unknown dispute action')
  onSubmitted?.(transaction.hash)
  const receipt = await transaction.wait()
  if (!receipt || receipt.status !== 1) throw new Error('The transaction was not confirmed')
  return { hash: receipt.hash, blockNumber: receipt.blockNumber }
}
