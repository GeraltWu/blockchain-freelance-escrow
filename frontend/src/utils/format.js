import { formatEther } from 'ethers'

// Compact address label; the full address remains available for copying.
export function shortenAddress(address, head = 6, tail = 4) {
  if (!address) return ''
  return `${address.slice(0, head)}...${address.slice(-tail)}`
}

// Format wei strings without floating-point arithmetic.
export function formatEth(wei, maxDecimals = 4) {
  const eth = formatEther(BigInt(wei))
  const [int, dec] = eth.split('.')
  if (!dec || maxDecimals <= 0) return int
  const trimmed = dec.slice(0, maxDecimals).replace(/0+$/, '')
  return trimmed ? `${int}.${trimmed}` : int
}
