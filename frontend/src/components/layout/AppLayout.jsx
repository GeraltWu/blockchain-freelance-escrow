import { AppShell, Center, Container, Loader } from '@mantine/core'
import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'
import { BottomNav } from './BottomNav.jsx'
import { HeaderBar } from './HeaderBar.jsx'
import { SideNav } from './SideNav.jsx'

// 手机端优先：顶部保留网络与钱包，底部固定主导航；宽屏增加侧栏。
export function AppLayout() {
  return (
    <AppShell
      header={{ height: { base: 44, sm: 60 } }}
      navbar={{ width: 240, breakpoint: 'sm', collapsed: { mobile: true } }}
      padding={{ base: 'xs', sm: 'md' }}
    >
      <AppShell.Header>
        <HeaderBar />
      </AppShell.Header>
      <AppShell.Navbar>
        <SideNav />
      </AppShell.Navbar>
      <AppShell.Main>
        <Container
          size="lg"
          pt={{ base: 'xs', sm: 'sm' }}
          pb={{ base: 'calc(68px + env(safe-area-inset-bottom))', sm: 'xl' }}
        >
          <Suspense fallback={<Center mih="40dvh"><Loader aria-label="Loading page" /></Center>}>
            <Outlet />
          </Suspense>
        </Container>
      </AppShell.Main>
      <BottomNav />
    </AppShell>
  )
}
