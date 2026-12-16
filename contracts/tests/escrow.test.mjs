import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { after, test } from 'node:test'
import { BrowserProvider, ContractFactory, keccak256, toUtf8Bytes } from 'ethers'
import ganache from 'ganache'
import solc from 'solc'

const contractDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const names = ['ProjectRegistry', 'EscrowCore', 'DisputeManager']
const sources = Object.fromEntries(names.map((name) => [`${name}.sol`, {
  content: readFileSync(join(contractDir, `${name}.sol`), 'utf8'),
}]))
const compiled = JSON.parse(solc.compile(JSON.stringify({
  language: 'Solidity', sources,
  settings: {
    optimizer: { enabled: true, runs: 200 }, evmVersion: 'shanghai',
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
  },
})))
const errors = compiled.errors?.filter((item) => item.severity === 'error') ?? []
assert.equal(errors.length, 0, errors.map((item) => item.formattedMessage).join('\n'))

const gasRows = new Map()
after(() => {
  assert.equal(gasRows.size, 14, 'Every business transaction type must have a gas measurement')
  console.log('\nMeasured gas on local Ganache (solc 0.8.34, optimizer 200 runs):')
  console.log('| Transaction | Gas used |')
  console.log('|---|---:|')
  for (const [name, gas] of gasRows) console.log(`| ${name} | ${gas} |`)
})

function artifact(name) {
  const contract = compiled.contracts[`${name}.sol`][name]
  return { abi: contract.abi, bytecode: `0x${contract.evm.bytecode.object}` }
}

async function setup() {
  // Keep local block times deterministic and avoid cached reads after instant mining.
  const provider = new BrowserProvider(ganache.provider({
    logging: { quiet: true }, wallet: { totalAccounts: 5 }, chain: { hardfork: 'shanghai' },
    miner: { timestampIncrement: 1 },
  }), undefined, { cacheTimeout: -1 })
  const [client, freelancer, arbitrator, outsider] = await Promise.all([0, 1, 2, 3].map((index) => provider.getSigner(index)))
  const deploy = async (name, ...args) => {
    const contract = await new ContractFactory(artifact(name).abi, artifact(name).bytecode, client).deploy(...args)
    await contract.waitForDeployment()
    return contract
  }
  const registry = await deploy('ProjectRegistry')
  const manager = await deploy('DisputeManager')
  const core = await deploy('EscrowCore', await registry.getAddress(), await manager.getAddress())
  await (await registry.initialize(await core.getAddress())).wait()
  await (await manager.initialize(await core.getAddress())).wait()
  return { provider, client, freelancer, arbitrator, outsider, registry, manager, core }
}

async function measured(name, txPromise) {
  const receipt = await (await txPromise).wait()
  assert.equal(receipt.status, 1)
  if (!gasRows.has(name)) gasRows.set(name, receipt.gasUsed.toString())
  return receipt
}

async function expectRevert(txPromise) {
  // A submitted transaction can still revert when mined. Check both stages.
  await assert.rejects(async () => (await txPromise).wait())
}

async function create(ctx, amounts = [100n], deadlineOffset = 3600) {
  const deadline = (await ctx.provider.getBlock('latest')).timestamp + deadlineOffset
  const descriptions = amounts.map((_, index) => `Milestone ${index + 1}`)
  const projectId = await ctx.registry.nextProjectId()
  await measured('createProject', ctx.registry.connect(ctx.client).createProject(
    await ctx.freelancer.getAddress(), await ctx.arbitrator.getAddress(), deadline, descriptions, amounts,
  ))
  return projectId
}

async function assertEscrowBalance(ctx) {
  const balance = BigInt(await ctx.provider.send('eth_getBalance', [await ctx.core.getAddress(), 'latest']))
  assert.equal(balance, await ctx.core.accountedWei())
}

test('create, fund, revise, approve, dispute, resolve, and withdraw', async () => {
  const ctx = await setup()
  const id = await create(ctx, [100n, 200n])
  await expectRevert(ctx.core.connect(ctx.outsider).acceptProject(id))
  await measured('acceptProject', ctx.core.connect(ctx.freelancer).acceptProject(id))
  await expectRevert(ctx.core.connect(ctx.client).fundEscrow(id, { value: 299n }))
  await measured('fundEscrow', ctx.core.connect(ctx.client).fundEscrow(id, { value: 300n }))
  await assertEscrowBalance(ctx)

  const hash = (text) => keccak256(toUtf8Bytes(text))
  await measured('submitMilestone', ctx.core.connect(ctx.freelancer).submitMilestone(id, 0, hash('first work')))
  await measured('requestRevision', ctx.core.connect(ctx.client).requestRevision(id, 0, hash('please revise')))
  await measured('resubmitMilestone', ctx.core.connect(ctx.freelancer).resubmitMilestone(id, 0, hash('revised work')))
  await measured('approveMilestone', ctx.core.connect(ctx.client).approveMilestone(id, 0))
  assert.equal(await ctx.core.creditOf(id, await ctx.freelancer.getAddress()), 100n)
  await assertEscrowBalance(ctx)

  await measured('submitMilestone', ctx.core.connect(ctx.freelancer).submitMilestone(id, 1, hash('second work')))
  await measured('raiseDispute', ctx.core.connect(ctx.client).raiseDispute(id, 1))
  const caseId = await ctx.core.caseIdOf(id, 1)
  await expectRevert(ctx.manager.connect(ctx.arbitrator).resolveDispute(caseId, true))
  await measured('submitEvidence', ctx.manager.connect(ctx.client).submitEvidence(caseId, hash('client evidence')))
  await measured('submitEvidence', ctx.manager.connect(ctx.freelancer).submitEvidence(caseId, hash('freelancer evidence')))
  await expectRevert(ctx.manager.connect(ctx.outsider).resolveDispute(caseId, true))
  await measured('resolveDispute', ctx.manager.connect(ctx.arbitrator).resolveDispute(caseId, true))
  assert.equal((await ctx.core.getProject(id)).status, 3n) // COMPLETED
  assert.equal(await ctx.core.creditOf(id, await ctx.freelancer.getAddress()), 300n)
  await measured('withdraw', ctx.core.connect(ctx.freelancer).withdraw(id))
  await expectRevert(ctx.core.connect(ctx.freelancer).withdraw(id))
  await assertEscrowBalance(ctx)
  assert.equal(await ctx.core.accountedWei(), 0n)
})

test('cancel before funding and refund an expired pending milestone', async () => {
  const ctx = await setup()
  const cancelled = await create(ctx)
  await measured('cancelUnfundedProject', ctx.core.connect(ctx.client).cancelUnfundedProject(cancelled))
  await expectRevert(ctx.core.connect(ctx.freelancer).acceptProject(cancelled))

  const id = await create(ctx, [500n])
  await measured('acceptProject', ctx.core.connect(ctx.freelancer).acceptProject(id))
  await measured('fundEscrow', ctx.core.connect(ctx.client).fundEscrow(id, { value: 500n }))
  await ctx.provider.send('evm_increaseTime', [3601])
  await ctx.provider.send('evm_mine', [])
  await expectRevert(ctx.core.connect(ctx.freelancer).submitMilestone(id, 0, keccak256(toUtf8Bytes('late'))))
  await measured('refundExpiredMilestone', ctx.core.connect(ctx.client).refundExpiredMilestone(id, 0))
  assert.equal(await ctx.core.creditOf(id, await ctx.client.getAddress()), 500n)
  await measured('withdraw', ctx.core.connect(ctx.client).withdraw(id))
  await assertEscrowBalance(ctx)
})

test('either party can split a dispute after the arbitrator timeout', async () => {
  const ctx = await setup()
  const id = await create(ctx, [101n])
  await measured('acceptProject', ctx.core.connect(ctx.freelancer).acceptProject(id))
  await measured('fundEscrow', ctx.core.connect(ctx.client).fundEscrow(id, { value: 101n }))
  await measured('submitMilestone', ctx.core.connect(ctx.freelancer).submitMilestone(id, 0, keccak256(toUtf8Bytes('work'))))
  await measured('raiseDispute', ctx.core.connect(ctx.client).raiseDispute(id, 0))
  const caseId = await ctx.core.caseIdOf(id, 0)
  const deadline = Number((await ctx.manager.getCase(caseId)).evidenceDeadline) + 7 * 24 * 60 * 60
  const now = (await ctx.provider.getBlock('latest')).timestamp
  await ctx.provider.send('evm_increaseTime', [deadline - now - 2])
  await ctx.provider.send('evm_mine', [])
  await expectRevert(ctx.manager.connect(ctx.client).resolveTimedOutDispute(caseId))
  await ctx.provider.send('evm_increaseTime', [3])
  await ctx.provider.send('evm_mine', [])
  await expectRevert(ctx.manager.connect(ctx.outsider).resolveTimedOutDispute(caseId))
  await measured('resolveTimedOutDispute', ctx.manager.connect(ctx.freelancer).resolveTimedOutDispute(caseId))
  assert.equal((await ctx.manager.getCase(caseId)).status, 2n) // TIMED_OUT
  assert.equal((await ctx.core.getMilestone(id, 0)).status, 6n) // SPLIT
  assert.equal((await ctx.core.getProject(id)).status, 3n) // COMPLETED
  assert.equal(await ctx.core.creditOf(id, await ctx.client.getAddress()), 51n)
  assert.equal(await ctx.core.creditOf(id, await ctx.freelancer.getAddress()), 50n)
  await expectRevert(ctx.manager.connect(ctx.client).resolveTimedOutDispute(caseId))
  await expectRevert(ctx.manager.connect(ctx.arbitrator).resolveDispute(caseId, true))
  await assertEscrowBalance(ctx)
  await measured('withdraw', ctx.core.connect(ctx.client).withdraw(id))
  await measured('withdraw', ctx.core.connect(ctx.freelancer).withdraw(id))
  await assertEscrowBalance(ctx)
  assert.equal(await ctx.core.accountedWei(), 0n)
})
