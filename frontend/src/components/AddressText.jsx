import { ActionIcon, Anchor, Group } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconCopy } from '@tabler/icons-react'
import { Mono } from './Mono.jsx'
import { shortenAddress } from '../utils/format.js'
import { blockExplorerUrl } from '../web3/wallet.js'

// Show a compact address while keeping the full value copyable.
export function AddressText({ address, chainId, size = 'sm' }) {
  const copy = async (e) => {
    e?.stopPropagation()
    try {
      await navigator.clipboard.writeText(address)
      notifications.show({ message: 'Address copied', color: 'green' })
    } catch {
      // 剪贴板不可用(非 https 环境等)时静默失败
    }
  }

  return (
    <Group gap={2} wrap="nowrap" className="address-text">
      <Anchor
        href={`${blockExplorerUrl(chainId)}/address/${address}`}
        target="_blank"
        rel="noreferrer"
        c="dimmed"
        underline="hover"
        size={size}
        onClick={(e) => e.stopPropagation()}
      >
        <Mono inherit title={address}>
          {shortenAddress(address)}
        </Mono>
      </Anchor>
      <ActionIcon
        variant="subtle"
        color="gray"
        size="sm"
        className="mobile-touch-target"
        onClick={copy}
        aria-label="Copy full address"
      >
        <IconCopy size={12} stroke={1.5} />
      </ActionIcon>
    </Group>
  )
}
