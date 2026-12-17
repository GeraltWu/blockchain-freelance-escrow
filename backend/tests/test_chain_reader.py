import unittest

from app.chain_reader import ChainReader, GET_MILESTONE, GET_PROJECT, NEXT_PROJECT_ID, decode_milestone, decode_project


PROJECT_RESULT = (
    '0x'
    + '0' * 24 + '11' * 20
    + '0' * 24 + '22' * 20
    + '0' * 24 + '33' * 20
    + f'{123456:064x}'
    + f'{2:064x}'
    + f'{2:064x}'
    + f'{900:064x}'
    + f'{700:064x}'
)
MILESTONE_RESULT = (
    '0x'
    + f'{32:064x}' + f'{256:064x}' + f'{400:064x}' + f'{1:064x}'
    + 'aa' * 32 + '00' * 32 + f'{0:064x}' + f'{123:064x}' + f'{0:064x}'
    + f'{6:064x}' + '44657369676e' + '00' * 26
)


class FakeRpc:
    def __init__(self):
        self.calls = []
        self.batches = []

    def call(self, method, params):
        self.calls.append((method, params))
        if method == 'eth_chainId':
            return hex(11155111)
        if method == 'eth_blockNumber':
            return hex(108)
        if method == 'eth_call':
            data = params[0]['data']
            if data == NEXT_PROJECT_ID:
                return hex(3)
            if data.startswith(GET_PROJECT):
                if int(data[len(GET_PROJECT):], 16) > 2:
                    raise RuntimeError('execution reverted: Project not found')
                return PROJECT_RESULT
            if data.startswith(GET_MILESTONE):
                return MILESTONE_RESULT
        raise AssertionError((method, params))

    def batch(self, calls, return_errors=False):
        self.batches.append(calls)
        results = []
        for method, params in calls:
            try:
                results.append(self.call(method, params))
            except RuntimeError as error:
                if not return_errors:
                    raise
                results.append(error)
        return results


class ReaderTest(unittest.TestCase):
    def config(self):
        return {
            'REGISTRY_ADDRESS': '0x' + '11' * 20,
            'CORE_ADDRESS': '0x' + '22' * 20,
            'TARGET_CHAIN_ID': 11155111,
        }

    def test_detail_needs_three_rpc_round_trips_at_one_block(self):
        rpc = FakeRpc()
        reader = ChainReader(self.config(), rpc=rpc)
        project = reader.project(1, include_milestones=True)
        self.assertEqual(len(project['milestones']), 2)
        self.assertEqual([len(batch) for batch in rpc.batches], [2, 2, 2])
        self.assertEqual(len(rpc.calls), 6)
        for method, params in rpc.calls:
            if method == 'eth_call':
                self.assertEqual(params[1], hex(108))
        self.assertEqual(reader.project_count, 2)
        self.assertEqual(len(rpc.calls), 6)

    def test_unknown_project_is_not_found_even_if_its_batched_getter_reverts(self):
        reader = ChainReader(self.config(), rpc=FakeRpc())
        self.assertIsNone(reader.project(3, include_milestones=True))

    def test_existing_project_rpc_failure_is_not_treated_as_not_found(self):
        class FailedProjectRpc(FakeRpc):
            def call(self, method, params):
                if method == 'eth_call' and params[0]['data'].startswith(GET_PROJECT):
                    raise RuntimeError('provider unavailable')
                return super().call(method, params)

        reader = ChainReader(self.config(), rpc=FailedProjectRpc())
        with self.assertRaisesRegex(RuntimeError, 'provider unavailable'):
            reader.project(1)

    def test_decodes_contract_results(self):
        project = decode_project(PROJECT_RESULT)
        milestone = decode_milestone(MILESTONE_RESULT)
        self.assertEqual(project['client'], '0x' + '11' * 20)
        self.assertEqual(project['status'], 'FUNDED')
        self.assertEqual(project['totalWei'], '900')
        self.assertEqual(milestone['description'], 'Design')
        self.assertEqual(milestone['workHash'], '0x' + 'aa' * 32)
        self.assertEqual(decode_milestone(MILESTONE_RESULT.replace(f'{1:064x}' + 'aa' * 32, f'{6:064x}' + 'aa' * 32))['status'], 'SPLIT')

    def test_reads_one_consistent_block_and_milestones(self):
        config = {
            'REGISTRY_ADDRESS': '0x' + '11' * 20,
            'CORE_ADDRESS': '0x' + '22' * 20,
            'TARGET_CHAIN_ID': 11155111,
        }
        rpc = FakeRpc()
        reader = ChainReader(config, rpc=rpc)
        self.assertEqual(reader.project_count, 2)
        self.assertIsNone(reader.project(3))
        project = reader.project(1, include_milestones=True)
        self.assertEqual(project['readBlock'], 108)
        self.assertEqual(len(project['milestones']), 2)
        self.assertEqual(project['milestones'][0]['description'], 'Design')
        for method, params in rpc.calls:
            if method == 'eth_call':
                self.assertEqual(params[1], hex(108))


if __name__ == '__main__':
    unittest.main()
