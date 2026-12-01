// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IEscrowRegistration {
    function registry() external view returns (address);
    function registerProject(
        uint256 projectId,
        address client,
        address freelancer,
        address arbitrator,
        uint64 deadline,
        string[] calldata descriptions,
        uint256[] calldata amountsWei
    ) external;
}

/// @notice Assigns project IDs and atomically registers each project in EscrowCore.
contract ProjectRegistry {
    address public immutable deployer;
    IEscrowRegistration public core;
    uint256 public nextProjectId = 1;

    event ProjectCreated(
        uint256 indexed projectId,
        address indexed client,
        address indexed freelancer,
        address arbitrator,
        uint256 totalWei,
        uint64 deadline
    );

    constructor() {
        deployer = msg.sender;
    }

    function initialize(address coreAddress) external {
        require(msg.sender == deployer, "Only deployer");
        require(address(core) == address(0), "Already initialized");
        require(coreAddress.code.length > 0, "Core is not a contract");
        require(IEscrowRegistration(coreAddress).registry() == address(this), "Wrong registry");
        core = IEscrowRegistration(coreAddress);
    }

    function createProject(
        address freelancer,
        address arbitrator,
        uint64 deadline,
        string[] calldata descriptions,
        uint256[] calldata amountsWei
    ) external returns (uint256 projectId) {
        require(address(core) != address(0), "Not initialized");
        require(freelancer != address(0) && arbitrator != address(0), "Zero participant");
        require(freelancer != msg.sender && arbitrator != msg.sender && arbitrator != freelancer, "Roles must differ");
        require(deadline > block.timestamp, "Deadline must be future");
        require(descriptions.length > 0 && descriptions.length <= 10, "Invalid milestone count");
        require(descriptions.length == amountsWei.length, "Array length mismatch");

        uint256 totalWei;
        for (uint256 i; i < amountsWei.length; ++i) {
            require(bytes(descriptions[i]).length > 0 && bytes(descriptions[i]).length <= 200, "Invalid description");
            require(amountsWei[i] > 0, "Zero milestone amount");
            totalWei += amountsWei[i];
        }

        projectId = nextProjectId++;
        core.registerProject(projectId, msg.sender, freelancer, arbitrator, deadline, descriptions, amountsWei);
        emit ProjectCreated(projectId, msg.sender, freelancer, arbitrator, totalWei, deadline);
    }
}
