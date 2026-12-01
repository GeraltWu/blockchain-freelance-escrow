import { Text, useMantineTheme } from '@mantine/core'

// Monospace text for amounts, addresses, and hashes.
export function Mono({ style, ...props }) {
  const theme = useMantineTheme()
  return (
    <Text
      component="span"
      {...props}
      style={{ fontFamily: theme.fontFamilyMonospace, ...style }}
    />
  )
}
