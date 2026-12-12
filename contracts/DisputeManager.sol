// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IEscrowRuling {
    function manager() external view returns (address);
    function participants(uint256 projectId) external view returns (address client, address freelancer, address arbitrator);
    function applyRuling(uint256 projectId, uint8 milestoneIndex, bool payFreelancer) external returns (uint256 amountWei);
    function applyTimeoutSplit(uint256 projectId, uint8 milestoneIndex) external returns (uint256 clientWei, uint256 freelancerWei);
}

/// @notice Stores evidence hashes and lets the project's arbitrator decide a disputed milestone.
contract DisputeManager {
    uint64 public constant EVIDENCE_PERIOD = 3 days;
    uint64 public constant ARBITRATION_TIMEOUT = 7 days;
    uint8 public constant MAX_EVIDENCE_PER_PARTY = 3;

    enum CaseStatus { OPEN, RESOLVED, TIMED_OUT }

    struct Case {
        uint256 projectId;
        uint8 milestoneIndex;
        address openedBy;
        uint64 openedAt;
        uint64 evidenceDeadline;
        CaseStatus status;
        bool payFreelancer;
    }

    address public immutable deployer;
    IEscrowRuling public core;
    uint256 public nextCaseId = 1;
    mapping(uint256 => Case) private cases;
    mapping(uint256 => mapping(address => bytes32[])) private evidenceHashes;

    event DisputeOpened(uint256 indexed caseId, uint256 indexed projectId, uint8 indexed milestoneIndex, address opener, uint64 evidenceDeadline);
    event EvidenceSubmitted(uint256 indexed caseId, address indexed submitter, bytes32 evidenceHash);
    event DisputeResolved(uint256 indexed caseId, uint256 indexed projectId, uint8 indexed milestoneIndex, bool payFreelancer, uint256 amountWei);
    event DisputeTimedOut(uint256 indexed caseId, uint256 indexed projectId, uint8 indexed milestoneIndex, uint256 clientWei, uint256 freelancerWei);

    constructor() {
        deployer = msg.sender;
    }

    function initialize(address coreAddress) external {
        require(msg.sender == deployer, "Only deployer");
        require(address(core) == address(0), "Already initialized");
        require(coreAddress.code.length > 0, "Core is not a contract");
        require(IEscrowRuling(coreAddress).manager() == address(this), "Wrong manager");
        core = IEscrowRuling(coreAddress);
    }

    function openCase(uint256 projectId, uint8 milestoneIndex, address opener) external returns (uint256 caseId) {
        require(msg.sender == address(core) && msg.sender != address(0), "Only core");
        caseId = nextCaseId++;
        uint64 nowTime = uint64(block.timestamp);
        uint64 deadline = nowTime + EVIDENCE_PERIOD;
        cases[caseId] = Case(projectId, milestoneIndex, opener, nowTime, deadline, CaseStatus.OPEN, false);
        emit DisputeOpened(caseId, projectId, milestoneIndex, opener, deadline);
    }

    function submitEvidence(uint256 caseId, bytes32 evidenceHash) external {
        Case storage disputeCase = _existingCase(caseId);
        require(disputeCase.status == CaseStatus.OPEN, "Case resolved");
        require(block.timestamp <= disputeCase.evidenceDeadline, "Evidence period ended");
        require(evidenceHash != bytes32(0), "Empty evidence hash");
        (address client, address freelancer,) = core.participants(disputeCase.projectId);
        require(msg.sender == client || msg.sender == freelancer, "Only parties");
        require(evidenceHashes[caseId][msg.sender].length < MAX_EVIDENCE_PER_PARTY, "Evidence limit reached");
        evidenceHashes[caseId][msg.sender].push(evidenceHash);
        emit EvidenceSubmitted(caseId, msg.sender, evidenceHash);
    }

    function resolveDispute(uint256 caseId, bool payFreelancer) external {
        Case storage disputeCase = _existingCase(caseId);
        require(disputeCase.status == CaseStatus.OPEN, "Case resolved");
        (address client, address freelancer, address arbitrator) = core.participants(disputeCase.projectId);
        require(msg.sender == arbitrator, "Only arbitrator");
        require(
            block.timestamp >= disputeCase.evidenceDeadline ||
            (evidenceHashes[caseId][client].length > 0 && evidenceHashes[caseId][freelancer].length > 0),
            "Evidence period active"
        );
        disputeCase.status = CaseStatus.RESOLVED;
        disputeCase.payFreelancer = payFreelancer;
        uint256 amountWei = core.applyRuling(disputeCase.projectId, disputeCase.milestoneIndex, payFreelancer);
        emit DisputeResolved(caseId, disputeCase.projectId, disputeCase.milestoneIndex, payFreelancer, amountWei);
    }

    function resolveTimedOutDispute(uint256 caseId) external {
        Case storage disputeCase = _existingCase(caseId);
        require(disputeCase.status == CaseStatus.OPEN, "Case resolved");
        (address client, address freelancer,) = core.participants(disputeCase.projectId);
        require(msg.sender == client || msg.sender == freelancer, "Only parties");
        require(block.timestamp >= uint256(disputeCase.evidenceDeadline) + ARBITRATION_TIMEOUT, "Arbitration period active");
        disputeCase.status = CaseStatus.TIMED_OUT;
        (uint256 clientWei, uint256 freelancerWei) = core.applyTimeoutSplit(disputeCase.projectId, disputeCase.milestoneIndex);
        emit DisputeTimedOut(caseId, disputeCase.projectId, disputeCase.milestoneIndex, clientWei, freelancerWei);
    }

    function getCase(uint256 caseId) external view returns (Case memory) {
        return _existingCase(caseId);
    }

    function evidenceCount(uint256 caseId, address user) external view returns (uint256) {
        _existingCase(caseId);
        return evidenceHashes[caseId][user].length;
    }

    function evidenceHashAt(uint256 caseId, address user, uint256 index) external view returns (bytes32) {
        _existingCase(caseId);
        return evidenceHashes[caseId][user][index];
    }

    function _existingCase(uint256 caseId) private view returns (Case storage disputeCase) {
        disputeCase = cases[caseId];
        require(caseId != 0 && caseId < nextCaseId, "Case not found");
    }
}
