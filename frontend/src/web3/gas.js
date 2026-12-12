import { Contract, formatEther } from 'ethers'

export async function estimateContractGas(signer, address, abi, method, args, overrides) {
  if (!signer?.provider) throw new Error('Connect a wallet to estimate gas')
  const contract = new Contract(address, abi, signer)
  const gasUnits = await contract[method].estimateGas(...args, ...(overrides ? [overrides] : []))
  const fees = await signer.provider.getFeeData()
  const price = fees.maxFeePerGas ?? fees.gasPrice
  return {
    gasUnits: gasUnits.toString(),
    maxCostEth: price == null ? null : formatEther(gasUnits * price),
  }
}
