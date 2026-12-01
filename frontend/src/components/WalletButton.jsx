import { Button, Group, Menu, Modal, Stack, Text } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconDownload, IconExternalLink, IconLogout, IconWallet } from '@tabler/icons-react'
import { useWallet } from '../hooks/useWallet.js'
import { blockExplorerUrl, hasWallet } from '../web3/wallet.js'
import { shortenAddress } from '../utils/format.js'
import { Mono } from './Mono.jsx'

// Persistent wallet entry in the header.

function InstallWalletModal({ opened, onClose }) {
  return (
    <Modal opened={opened} onClose={onClose} title="Wallet not detected" centered>
      <Stack gap="sm">
        <Text size="sm">
          On your phone, open this site in the browser inside your wallet app, then connect again.
          On desktop, install an EIP-1193 compatible wallet such as MetaMask and refresh this page.
        </Text>
        <Button
          component="a"
          href="https://metamask.io/download/"
          target="_blank"
          rel="noreferrer"
          leftSection={<IconDownload size={16} stroke={1.5} />}
        >
          Install MetaMask
        </Button>
      </Stack>
    </Modal>
  )
}

export function WalletButton() {
  const { status, address, chainId, balanceEth, connect, disconnect } = useWallet()
  const [installOpened, { open: openInstall, close: closeInstall }] = useDisclosure(false)

  // 未装插件:不发连接请求,直接提示安装(见需求第 1 步「检测钱包」)
  const handleConnect = () => {
    if (!hasWallet()) {
      openInstall()
      return
    }
    connect()
  }

  // 连接中:loading 状态
  if (status === 'connecting') {
    return (
      <Button loading size="sm" px={{ base: 'xs', xs: 'md' }} className="mobile-touch-target mobile-header-wallet" aria-label="Connecting wallet">
        <Text span fz={{ base: 12, sm: 'inherit' }}>Connecting…</Text>
      </Button>
    )
  }

  // 未连接:纯色填充,醒目
  if (status !== 'connected' || !address) {
    return (
      <>
        <Button
          leftSection={<IconWallet size={16} stroke={1.5} />}
          onClick={handleConnect}
          size="sm"
          px={{ base: 'xs', xs: 'md' }}
          className="mobile-touch-target mobile-header-wallet"
          aria-label="Connect wallet"
        >
          <Text span fz={{ base: 12, sm: 'inherit' }} hiddenFrom="xs">Connect</Text>
          <Text span visibleFrom="xs">Connect Wallet</Text>
        </Button>
        <InstallWalletModal opened={installOpened} onClose={closeInstall} />
      </>
    )
  }

  // 已连接:缩写地址 + 余额,点击弹出下拉菜单
  return (
    <Menu position="bottom-end" withArrow shadow="md" width={240}>
      <Menu.Target>
        <Button
          variant="light"
          leftSection={<IconWallet size={16} stroke={1.5} />}
          size="sm"
          className="mobile-touch-target mobile-header-wallet"
        >
          <Group gap={6} wrap="nowrap">
            <Mono inherit className="mobile-wallet-address">{shortenAddress(address)}</Mono>
            {balanceEth && (
              <Mono inherit c="dimmed" visibleFrom="sm">
                {balanceEth} ETH
              </Mono>
            )}
          </Group>
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>
          {/* 完整地址较长,允许在菜单宽度内折行,避免溢出 */}
          <Mono inherit size="xs" c="dimmed" style={{ wordBreak: 'break-all' }}>
            {address}
          </Mono>
        </Menu.Label>
        <Menu.Item
          component="a"
          href={`${blockExplorerUrl(chainId)}/address/${address}`}
          target="_blank"
          rel="noreferrer"
          leftSection={<IconExternalLink size={14} stroke={1.5} />}
        >
          View on block explorer
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item
          color="red"
          leftSection={<IconLogout size={14} stroke={1.5} />}
          onClick={disconnect}
        >
          Disconnect
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  )
}
