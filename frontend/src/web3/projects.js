import { Contract, getAddress } from 'ethers'
import registryAbi from './abi/ProjectRegistry.json'
import { TARGET_CHAIN_ID } from './wallet.js'
import { estimateContractGas } from './gas.js'

export function registryAddress() {
  const configured = import.meta.env.VITE_REGISTRY_ADDRESS
  if (!configured) return null
  try {
    return getAddress(configured)
  } catch {
    return null
  }
}

export function estimateCreateProjectGas({ signer, freelancer, arbitrator, deadline, descriptions, amountsWei }) {
  const address = registryAddress()
  if (!address) throw new Error('ProjectRegistry address is missing')
  return estimateContractGas(signer, address, registryAbi, 'createProject', [freelancer, arbitrator, deadline, descriptions, amountsWei])
}

export async function createProjectOnChain({ signer, freelancer, arbitrator, deadline, descriptions, amountsWei, onSubmitted }) {
  const address = registryAddress()
  if (!address) throw new Error('Project creation is not available yet')
  const network = await signer.provider.getNetwork()
  if (Number(network.chainId) !== TARGET_CHAIN_ID) throw new Error('Switch to Sepolia before creating a project')

  const contract = new Contract(address, registryAbi, signer)
  const tx = await contract.createProject(freelancer, arbitrator, deadline, descriptions, amountsWei)
  onSubmitted?.(tx.hash)
  const receipt = await tx.wait()
  if (!receipt || receipt.status !== 1) throw new Error('The transaction was not confirmed')

  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== address.toLowerCase()) continue
    try {
      const event = contract.interface.parseLog(log)
      if (event?.name === 'ProjectCreated') {
        return { projectId: event.args.projectId.toString(), txHash: receipt.hash, blockNumber: receipt.blockNumber }
      }
    } catch {
      // Ignore logs not matching the registry event.
    }
  }
  throw new Error('ProjectCreated event was missing from the transaction receipt')
}
