import { Button, Stack, Text } from '@mantine/core'
import { useState } from 'react'

export function GasEstimate({ estimate, disabled = false }) {
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)

  async function calculate() {
    setPending(true)
    setResult(null)
    setError(null)
    try {
      setResult(await estimate())
    } catch (failure) {
      setError(failure?.shortMessage || failure?.reason || failure?.message || 'Gas estimate unavailable')
    } finally {
      setPending(false)
    }
  }

  return <Stack gap={4}>
    <Button size="xs" variant="default" w="fit-content" loading={pending} disabled={disabled} onClick={calculate}>Estimate gas</Button>
    {result && <Text size="xs">About {Number(result.gasUnits).toLocaleString('en-GB')} gas{result.maxCostEth && `; up to ${result.maxCostEth} ETH at the current fee quote`}. Your wallet shows the final fee.</Text>}
    {error && <Text size="xs" c="orange">Estimate unavailable: {error}</Text>}
  </Stack>
}
