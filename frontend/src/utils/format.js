import { formatEther } from 'ethers'

const dateTimeOptions = {
  day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}
const fullDateTime = new Intl.DateTimeFormat('en-GB', { ...dateTimeOptions, year: 'numeric' })
const compactDateTime = new Intl.DateTimeFormat('en-GB', dateTimeOptions)

// Use English labels and a 24-hour clock while preserving the user's local time zone.
export function formatDateTime(value, { compact = false } = {}) {
  if (value == null || value === '') return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return (compact ? compactDateTime : fullDateTime).format(date)
}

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
