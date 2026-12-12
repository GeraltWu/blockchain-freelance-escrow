// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IDisputeOpening {
    function openCase(uint256 projectId, uint8 milestoneIndex, address opener) external returns (uint256 caseId);
}

/// @notice Holds ETH for all V2 projects and enforces milestone state transitions.
contract EscrowCore {
    uint64 public constant REVIEW_PERIOD = 7 days;

    enum ProjectStatus { CREATED, ACCEPTED, FUNDED, COMPLETED, CANCELLED }
    enum MilestoneStatus { PENDING, SUBMITTED, REVISION_REQUESTED, DISPUTED, RELEASED, REFUNDED, SPLIT }

    struct Project {
        address client;
        address freelancer;
        address arbitrator;
        uint64 deadline;
        uint8 milestoneCount;
        ProjectStatus status;
        uint256 totalWei;
        uint256 unresolvedWei;
    }

    struct Milestone {
        string description;
        uint256 amountWei;
        MilestoneStatus status;
        bytes32 workHash;
        bytes32 revisionReasonHash;
        uint8 revisionCount;
        uint64 lastSubmittedAt;
        uint64 resolvedAt;
    }

    address public immutable registry;
    address public immutable manager;
    uint256 public accountedWei;
    bool private withdrawing;

    mapping(uint256 => Project) private projects;
    mapping(uint256 => Milestone[]) private milestones;
    mapping(uint256 => mapping(address => uint256)) private credits;
    mapping(uint256 => mapping(uint8 => uint256)) private caseForMilestone;

    event ProjectAccepted(uint256 indexed projectId, address indexed freelancer);
    event ProjectCancelled(uint256 indexed projectId);
    event ProjectFunded(uint256 indexed projectId, uint256 totalWei);
    event MilestoneSubmitted(uint256 indexed projectId, uint8 indexed milestoneIndex, bytes32 workHash, uint64 submittedAt);
    event RevisionRequested(uint256 indexed projectId, uint8 indexed milestoneIndex, bytes32 reasonHash);
    event MilestoneResubmitted(uint256 indexed projectId, uint8 indexed milestoneIndex, bytes32 workHash, uint64 submittedAt);
    event MilestoneApproved(uint256 indexed projectId, uint8 indexed milestoneIndex, uint256 amountWei);
    event MilestoneRefunded(uint256 indexed projectId, uint8 indexed milestoneIndex, uint256 amountWei);
    event Withdrawal(uint256 indexed projectId, address indexed recipient, uint256 amountWei);

    constructor(address registryAddress, address managerAddress) {
        require(registryAddress.code.length > 0 && managerAddress.code.length > 0, "Invalid contract address");
        require(registryAddress != managerAddress, "Contracts must differ");
        registry = registryAddress;
        manager = managerAddress;
    }

    function registerProject(
        uint256 projectId,
        address client,
        address freelancer,
        address arbitrator,
        uint64 deadline,
        string[] calldata descriptions,
        uint256[] calldata amountsWei
    ) external {
        require(msg.sender == registry, "Only registry");
        require(projectId != 0 && projects[projectId].client == address(0), "Project already exists");
        require(client != address(0) && freelancer != address(0) && arbitrator != address(0), "Zero participant");
        require(client != freelancer && client != arbitrator && freelancer != arbitrator, "Roles must differ");
        require(deadline > block.timestamp, "Deadline must be future");
        require(descriptions.length > 0 && descriptions.length <= 10 && descriptions.length == amountsWei.length, "Invalid milestones");

        uint256 totalWei;
        for (uint256 i; i < amountsWei.length; ++i) {
            require(bytes(descriptions[i]).length > 0 && bytes(descriptions[i]).length <= 200, "Invalid description");
            require(amountsWei[i] > 0, "Zero milestone amount");
            totalWei += amountsWei[i];
            milestones[projectId].push(Milestone(descriptions[i], amountsWei[i], MilestoneStatus.PENDING, bytes32(0), bytes32(0), 0, 0, 0));
        }

        projects[projectId] = Project(client, freelancer, arbitrator, deadline, uint8(amountsWei.length), ProjectStatus.CREATED, totalWei, 0);
    }

    function acceptProject(uint256 projectId) external {
        Project storage project = _project(projectId);
        require(msg.sender == project.freelancer, "Only freelancer");
        require(project.status == ProjectStatus.CREATED, "Project not created");
        project.status = ProjectStatus.ACCEPTED;
        emit ProjectAccepted(projectId, msg.sender);
    }

    function cancelUnfundedProject(uint256 projectId) external {
        Project storage project = _project(projectId);
        require(msg.sender == project.client, "Only client");
        require(project.status == ProjectStatus.CREATED || project.status == ProjectStatus.ACCEPTED, "Project already funded");
        project.status = ProjectStatus.CANCELLED;
        emit ProjectCancelled(projectId);
    }

    function fundEscrow(uint256 projectId) external payable {
        Project storage project = _project(projectId);
        require(msg.sender == project.client, "Only client");
        require(project.status == ProjectStatus.ACCEPTED, "Project not accepted");
        require(block.timestamp <= project.deadline, "Project deadline passed");
        require(msg.value == project.totalWei, "Incorrect deposit");
        project.status = ProjectStatus.FUNDED;
        project.unresolvedWei = msg.value;
        accountedWei += msg.value;
        emit ProjectFunded(projectId, msg.value);
    }

    function submitMilestone(uint256 projectId, uint8 milestoneIndex, bytes32 workHash) external {
        Project storage project = _fundedProject(projectId);
        require(msg.sender == project.freelancer, "Only freelancer");
        require(block.timestamp <= project.deadline, "Project deadline passed");
        Milestone storage milestone = _milestone(projectId, milestoneIndex);
        require(milestone.status == MilestoneStatus.PENDING, "Milestone not pending");
        require(workHash != bytes32(0), "Empty work hash");
        milestone.status = MilestoneStatus.SUBMITTED;
        milestone.workHash = workHash;
        milestone.lastSubmittedAt = uint64(block.timestamp);
        emit MilestoneSubmitted(projectId, milestoneIndex, workHash, milestone.lastSubmittedAt);
    }

    function requestRevision(uint256 projectId, uint8 milestoneIndex, bytes32 reasonHash) external {
        Project storage project = _fundedProject(projectId);
        require(msg.sender == project.client, "Only client");
        Milestone storage milestone = _milestone(projectId, milestoneIndex);
        require(milestone.status == MilestoneStatus.SUBMITTED, "Milestone not submitted");
        require(milestone.revisionCount == 0, "Revision limit reached");
        require(reasonHash != bytes32(0), "Empty reason hash");
        milestone.status = MilestoneStatus.REVISION_REQUESTED;
        milestone.revisionReasonHash = reasonHash;
        milestone.revisionCount = 1;
        emit RevisionRequested(projectId, milestoneIndex, reasonHash);
    }

    function resubmitMilestone(uint256 projectId, uint8 milestoneIndex, bytes32 workHash) external {
        Project storage project = _fundedProject(projectId);
        require(msg.sender == project.freelancer, "Only freelancer");
        Milestone storage milestone = _milestone(projectId, milestoneIndex);
        require(milestone.status == MilestoneStatus.REVISION_REQUESTED, "Revision not requested");
        require(workHash != bytes32(0), "Empty work hash");
        milestone.status = MilestoneStatus.SUBMITTED;
        milestone.workHash = workHash;
        milestone.lastSubmittedAt = uint64(block.timestamp);
        emit MilestoneResubmitted(projectId, milestoneIndex, workHash, milestone.lastSubmittedAt);
    }

    function approveMilestone(uint256 projectId, uint8 milestoneIndex) external {
        Project storage project = _fundedProject(projectId);
        require(msg.sender == project.client, "Only client");
        Milestone storage milestone = _milestone(projectId, milestoneIndex);
        require(milestone.status == MilestoneStatus.SUBMITTED, "Milestone not submitted");
        uint256 amountWei = _settle(projectId, milestoneIndex, MilestoneStatus.RELEASED, project.freelancer);
        emit MilestoneApproved(projectId, milestoneIndex, amountWei);
    }

    function raiseDispute(uint256 projectId, uint8 milestoneIndex) external returns (uint256 caseId) {
        Project storage project = _fundedProject(projectId);
        require(msg.sender == project.client || msg.sender == project.freelancer, "Only parties");
        Milestone storage milestone = _milestone(projectId, milestoneIndex);
        require(milestone.status == MilestoneStatus.SUBMITTED || milestone.status == MilestoneStatus.REVISION_REQUESTED, "Milestone not disputable");
        if (msg.sender == project.freelancer && milestone.status == MilestoneStatus.SUBMITTED) {
            require(block.timestamp >= uint256(milestone.lastSubmittedAt) + REVIEW_PERIOD, "Review period active");
        }
        require(caseForMilestone[projectId][milestoneIndex] == 0, "Case already opened");
        milestone.status = MilestoneStatus.DISPUTED;
        caseId = IDisputeOpening(manager).openCase(projectId, milestoneIndex, msg.sender);
        caseForMilestone[projectId][milestoneIndex] = caseId;
    }

    function applyRuling(uint256 projectId, uint8 milestoneIndex, bool payFreelancer) external returns (uint256 amountWei) {
        require(msg.sender == manager, "Only manager");
        Project storage project = _fundedProject(projectId);
        Milestone storage milestone = _milestone(projectId, milestoneIndex);
        require(milestone.status == MilestoneStatus.DISPUTED && caseForMilestone[projectId][milestoneIndex] != 0, "No open dispute");
        amountWei = _settle(
            projectId,
            milestoneIndex,
            payFreelancer ? MilestoneStatus.RELEASED : MilestoneStatus.REFUNDED,
            payFreelancer ? project.freelancer : project.client
        );
    }

    function applyTimeoutSplit(uint256 projectId, uint8 milestoneIndex) external returns (uint256 clientWei, uint256 freelancerWei) {
        require(msg.sender == manager, "Only manager");
        Project storage project = _fundedProject(projectId);
        Milestone storage milestone = _milestone(projectId, milestoneIndex);
        require(milestone.status == MilestoneStatus.DISPUTED && caseForMilestone[projectId][milestoneIndex] != 0, "No open dispute");
        freelancerWei = milestone.amountWei / 2;
        clientWei = milestone.amountWei - freelancerWei;
        milestone.status = MilestoneStatus.SPLIT;
        milestone.resolvedAt = uint64(block.timestamp);
        project.unresolvedWei -= milestone.amountWei;
        credits[projectId][project.client] += clientWei;
        credits[projectId][project.freelancer] += freelancerWei;
        _completeIfResolved(projectId);
    }

    function refundExpiredMilestone(uint256 projectId, uint8 milestoneIndex) external {
        Project storage project = _fundedProject(projectId);
        require(msg.sender == project.client, "Only client");
        require(block.timestamp > project.deadline, "Project deadline active");
        Milestone storage milestone = _milestone(projectId, milestoneIndex);
        require(milestone.status == MilestoneStatus.PENDING, "Milestone not pending");
        uint256 amountWei = _settle(projectId, milestoneIndex, MilestoneStatus.REFUNDED, project.client);
        emit MilestoneRefunded(projectId, milestoneIndex, amountWei);
    }

    function withdraw(uint256 projectId) external {
        require(!withdrawing, "Reentrant withdrawal");
        Project storage project = _project(projectId);
        require(msg.sender == project.client || msg.sender == project.freelancer, "Only parties");
        uint256 amountWei = credits[projectId][msg.sender];
        require(amountWei > 0, "No credit");
        withdrawing = true;
        credits[projectId][msg.sender] = 0;
        accountedWei -= amountWei;
        (bool sent,) = payable(msg.sender).call{value: amountWei}("");
        require(sent, "ETH transfer failed");
        withdrawing = false;
        emit Withdrawal(projectId, msg.sender, amountWei);
    }

    function getProject(uint256 projectId) external view returns (Project memory) {
        return _project(projectId);
    }

    function getMilestone(uint256 projectId, uint8 milestoneIndex) external view returns (Milestone memory) {
        _project(projectId);
        return _milestone(projectId, milestoneIndex);
    }

    function participants(uint256 projectId) external view returns (address client, address freelancer, address arbitrator) {
        Project storage project = _project(projectId);
        return (project.client, project.freelancer, project.arbitrator);
    }

    function caseIdOf(uint256 projectId, uint8 milestoneIndex) external view returns (uint256) {
        _project(projectId);
        _milestone(projectId, milestoneIndex);
        return caseForMilestone[projectId][milestoneIndex];
    }

    function creditOf(uint256 projectId, address user) external view returns (uint256) {
        _project(projectId);
        return credits[projectId][user];
    }

    function _settle(uint256 projectId, uint8 milestoneIndex, MilestoneStatus finalStatus, address recipient) private returns (uint256 amountWei) {
        Project storage project = projects[projectId];
        Milestone storage milestone = milestones[projectId][milestoneIndex];
        amountWei = milestone.amountWei;
        milestone.status = finalStatus;
        milestone.resolvedAt = uint64(block.timestamp);
        project.unresolvedWei -= amountWei;
        credits[projectId][recipient] += amountWei;

        _completeIfResolved(projectId);
    }

    function _completeIfResolved(uint256 projectId) private {
        Project storage project = projects[projectId];
        bool allResolved = true;
        for (uint8 i; i < project.milestoneCount; ++i) {
            MilestoneStatus status = milestones[projectId][i].status;
            if (status != MilestoneStatus.RELEASED && status != MilestoneStatus.REFUNDED && status != MilestoneStatus.SPLIT) {
                allResolved = false;
                break;
            }
        }
        if (allResolved) project.status = ProjectStatus.COMPLETED;
    }

    function _project(uint256 projectId) private view returns (Project storage project) {
        project = projects[projectId];
        require(project.client != address(0), "Project not found");
    }

    function _fundedProject(uint256 projectId) private view returns (Project storage project) {
        project = _project(projectId);
        require(project.status == ProjectStatus.FUNDED, "Project not funded");
    }

    function _milestone(uint256 projectId, uint8 milestoneIndex) private view returns (Milestone storage milestone) {
        require(milestoneIndex < projects[projectId].milestoneCount, "Milestone not found");
        milestone = milestones[projectId][milestoneIndex];
    }

    receive() external payable {
        revert("Use fundEscrow");
    }
}
