import { Badge, Group, Text, ThemeIcon } from '@mantine/core'
import { IconShieldLock } from '@tabler/icons-react'
import { ColorSchemeToggle } from '../ColorSchemeToggle.jsx'
import { WalletButton } from '../WalletButton.jsx'
import { useWallet } from '../../hooks/useWallet.js'
import { chainName, TARGET_CHAIN_ID } from '../../web3/wallet.js'

// 顶部栏在手机上也显示网络，避免用户在错误网络中发起签名。
function NetworkBadge() {
  const { chainId } = useWallet()
  const wrongNetwork = chainId != null && chainId !== TARGET_CHAIN_ID
  const name = chainId ? chainName(chainId) : chainName(TARGET_CHAIN_ID)
  const dotClass = `network-dot${wrongNetwork ? ' network-dot-wrong' : chainId ? '' : ' network-dot-offline'}`
  const statusLabel = chainId == null
    ? `Target network: ${name}; wallet not connected`
    : `Network: ${name}${wrongNetwork ? '; switch to Sepolia before transacting' : ''}`

  return (
    <>
      <Group gap={5} hiddenFrom="sm" role="status" aria-label={statusLabel} wrap="nowrap">
        <span className={dotClass} aria-hidden="true" />
        <Text span fz={12} fw={600} c={wrongNetwork ? 'red' : 'dimmed'}>
          {wrongNetwork ? 'Wrong chain' : 'Sepolia'}
        </Text>
      </Group>
      <Badge
        visibleFrom="sm"
        variant="light"
        color={wrongNetwork ? 'red' : chainId ? 'green' : 'gray'}
        size="sm"
        leftSection={<span className={dotClass} />}
        aria-label={statusLabel}
      >
        {name}
      </Badge>
    </>
  )
}

export function HeaderBar() {
  return (
    <Group h="100%" pl={{ base: 'calc(var(--mantine-spacing-xs) + var(--mantine-spacing-md))', sm: 'md' }} pr={{ base: 'xs', sm: 'md' }} justify="space-between" wrap="nowrap">
      <Group gap={{ base: 4, sm: 'sm' }} wrap="nowrap">
        <ThemeIcon variant="gradient" gradient={{ from: 'blue', to: 'cyan' }} size={32} radius="md" visibleFrom="sm">
          <IconShieldLock size={18} stroke={1.5} />
        </ThemeIcon>
        <Text fw={700} size="lg" visibleFrom="sm">
          Freelance Escrow
        </Text>
        <NetworkBadge />
      </Group>

      <Group gap={{ base: 4, sm: 'xs' }} wrap="nowrap">
        <ColorSchemeToggle />
        <WalletButton />
      </Group>
    </Group>
  )
}
