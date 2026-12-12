import { Contract, getAddress, keccak256, toUtf8Bytes } from 'ethers'
import coreAbi from './abi/EscrowCore.json'
import { TARGET_CHAIN_ID } from './wallet.js'
import { estimateContractGas } from './gas.js'

const PROJECT_STATUSES = ['CREATED', 'ACCEPTED', 'FUNDED', 'COMPLETED', 'CANCELLED']
const MILESTONE_STATUSES = ['PENDING', 'SUBMITTED', 'REVISION_REQUESTED', 'DISPUTED', 'RELEASED', 'REFUNDED', 'SPLIT']
const asDate = (seconds) => seconds ? new Date(Number(seconds) * 1000).toISOString() : null

export function coreAddress() {
  const configured = import.meta.env.VITE_CORE_ADDRESS
  if (!configured) return null
  try { return getAddress(configured) } catch { return null }
}

function coreContract(runner) {
  const address = coreAddress()
  if (!address) throw new Error('Escrow transactions are not configured yet')
  return new Contract(address, coreAbi, runner)
}

async function confirmedReceipt(transaction, onSubmitted) {
  onSubmitted?.(transaction.hash)
  const receipt = await transaction.wait()
  if (!receipt || receipt.status !== 1) throw new Error('The transaction was not confirmed')
  return { hash: receipt.hash, blockNumber: receipt.blockNumber }
}

async function assertSepolia(signer) {
  if (Number((await signer.provider.getNetwork()).chainId) !== TARGET_CHAIN_ID) {
    throw new Error('Switch to Sepolia before sending a transaction')
  }
}

export async function getCreditWei(provider, projectId, user) {
  if (Number((await provider.getNetwork()).chainId) !== TARGET_CHAIN_ID) return null
  return (await coreContract(provider).creditOf(projectId, user)).toString()
}

export async function getProjectAfterTransaction(provider, cachedProject, milestoneIndex, blockNumber) {
  if (Number((await provider.getNetwork()).chainId) !== TARGET_CHAIN_ID) throw new Error('Switch to Sepolia to read project state')
  const core = coreContract(provider)
  const options = { blockTag: blockNumber }
  const [chainProject, chainMilestone] = await Promise.all([
    core.getProject(cachedProject.projectId, options),
    milestoneIndex == null ? null : core.getMilestone(cachedProject.projectId, milestoneIndex, options),
  ])
  const status = PROJECT_STATUSES[Number(chainProject.status)]
  if (!status) throw new Error('Unknown on-chain project status')
  const milestones = [...cachedProject.milestones]
  if (chainMilestone) {
    const milestoneStatus = MILESTONE_STATUSES[Number(chainMilestone.status)]
    if (!milestoneStatus || !milestones[milestoneIndex]) throw new Error('Unknown on-chain milestone state')
    milestones[milestoneIndex] = {
      ...milestones[milestoneIndex],
      description: chainMilestone.description,
      amountWei: chainMilestone.amountWei.toString(),
      status: milestoneStatus,
      workHash: chainMilestone.workHash,
      revisionReasonHash: chainMilestone.revisionReasonHash,
      revisionCount: Number(chainMilestone.revisionCount),
      lastSubmittedAt: asDate(chainMilestone.lastSubmittedAt),
      resolvedAt: asDate(chainMilestone.resolvedAt),
    }
  }
  return {
    ...cachedProject,
    readBlock: blockNumber,
    client: chainProject.client,
    freelancer: chainProject.freelancer,
    arbitrator: chainProject.arbitrator,
    deadline: asDate(chainProject.deadline),
    status,
    totalWei: chainProject.totalWei.toString(),
    unresolvedWei: chainProject.unresolvedWei.toString(),
    milestones,
  }
}

export async function sendProjectAction({ signer, projectId, action, totalWei, onSubmitted }) {
  await assertSepolia(signer)
  const core = coreContract(signer)
  let transaction
  if (action === 'accept') transaction = await core.acceptProject(projectId)
  else if (action === 'cancel') transaction = await core.cancelUnfundedProject(projectId)
  else if (action === 'fund') transaction = await core.fundEscrow(projectId, { value: BigInt(totalWei) })
  else if (action === 'withdraw') transaction = await core.withdraw(projectId)
  else throw new Error('Unknown project action')
  return confirmedReceipt(transaction, onSubmitted)
}

export function estimateEscrowActionGas({ signer, projectId, milestoneIndex, action, totalWei, content }) {
  const address = coreAddress()
  if (!address) throw new Error('EscrowCore address is missing')
  const hash = content ? keccak256(toUtf8Bytes(content)) : null
  const calls = {
    accept: ['acceptProject', [projectId]],
    cancel: ['cancelUnfundedProject', [projectId]],
    fund: ['fundEscrow', [projectId]],
    withdraw: ['withdraw', [projectId]],
    submit: ['submitMilestone', [projectId, milestoneIndex, hash]],
    resubmit: ['resubmitMilestone', [projectId, milestoneIndex, hash]],
    revise: ['requestRevision', [projectId, milestoneIndex, hash]],
    approve: ['approveMilestone', [projectId, milestoneIndex]],
    refund: ['refundExpiredMilestone', [projectId, milestoneIndex]],
    dispute: ['raiseDispute', [projectId, milestoneIndex]],
  }
  const call = calls[action]
  if (!call) throw new Error('Unknown escrow action')
  return estimateContractGas(signer, address, coreAbi, call[0], call[1], action === 'fund' ? { value: BigInt(totalWei) } : undefined)
}

export async function sendMilestoneAction({ signer, projectId, milestoneIndex, action, content, onSubmitted }) {
  await assertSepolia(signer)
  const core = coreContract(signer)
  let transaction
  if (['submit', 'resubmit', 'revise'].includes(action)) {
    if (!content || content.length > 1000) throw new Error('Enter 1–1000 characters before sending')
    const contentHash = keccak256(toUtf8Bytes(content))
    if (action === 'submit') transaction = await core.submitMilestone(projectId, milestoneIndex, contentHash)
    else if (action === 'resubmit') transaction = await core.resubmitMilestone(projectId, milestoneIndex, contentHash)
    else transaction = await core.requestRevision(projectId, milestoneIndex, contentHash)
  } else if (action === 'approve') transaction = await core.approveMilestone(projectId, milestoneIndex)
  else if (action === 'refund') transaction = await core.refundExpiredMilestone(projectId, milestoneIndex)
  else if (action === 'dispute') transaction = await core.raiseDispute(projectId, milestoneIndex)
  else throw new Error('Unknown milestone action')
  return confirmedReceipt(transaction, onSubmitted)
}
