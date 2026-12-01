import { Box, Group, Stack, Text, UnstyledButton } from '@mantine/core'
import { Link, useLocation } from 'react-router-dom'
import { NAV_LINKS } from './navLinks.js'

// Mobile primary navigation stays visible above the safe area.
export function BottomNav() {
  const { pathname } = useLocation()

  return (
    <Box component="nav" className="bottom-nav" hiddenFrom="sm" aria-label="Primary navigation">
      <Group h="100%" grow gap={0} wrap="nowrap">
        {NAV_LINKS.map(({ to, label, mobileLabel, icon: Icon, end }) => {
          const active = end ? pathname === to : pathname.startsWith(to)

          return (
            <UnstyledButton
              key={to}
              component={Link}
              to={to}
              className="bottom-nav-link"
              data-active={active || undefined}
              aria-current={active ? 'page' : undefined}
            >
              <Stack align="center" justify="center" gap={1} h="100%">
                <Icon size={24} stroke={active ? 2 : 1.5} />
                <Text fz={12} lh={1.1} fw={active ? 600 : 500}>
                  {mobileLabel || label}
                </Text>
              </Stack>
            </UnstyledButton>
          )
        })}
      </Group>
    </Box>
  )
}
