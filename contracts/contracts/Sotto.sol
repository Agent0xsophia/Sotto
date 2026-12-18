// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint64, ebool, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @dev Minimal surface of a confidential token (see ConfidentialUSDMock): transfer an existing ciphertext.
interface IConfidentialToken {
    function confidentialTransfer(address to, euint64 amount) external;
}

/// @title Sotto - confidential volume rebates
/// @notice Suppliers publish rebate programmes with encrypted tiers. Buyers submit their purchase
///         volume encrypted. The contract computes each buyer's rebate on ciphertext and only the
///         programme total is ever revealed. Individual volumes and rebates stay encrypted.
/// @dev One deployment serves many suppliers (any address can create a programme).
contract Sotto is ZamaMultiChainConfig {
    uint8 public constant MAX_TIERS = 8;
    /// @notice Volumes are in whole currency units scaled by 100 (cents), rebates in the same unit.
    uint64 public constant MAX_VOLUME = 1_000_000_000_000_000; // 1e15 cents guard rail

    struct Grant {
        address auditor;
        uint64 validUntil;
    }

    struct Buyer {
        bool joined;
        bool computed;
        bool paid;
        address paidToken;
        euint64 volume;
        euint64 rebate;
    }

    struct Program {
        address supplier;
        uint64 deadline;
        uint8 tierCount;
        euint64[] tierRateBps; // encrypted rate per tier, basis points (1% = 100)
        euint64[] tierMinVolume; // encrypted minimum volume per tier, cents
        euint64 totalRebate; // encrypted sum of all buyer rebates
        address[] buyers;
        mapping(address => Buyer) buyerData;
        bool finalized;
        bool revealed;
        uint64 revealedTotal;
        bytes32 revealedHandle;
    }

    uint256 public programCount;
    mapping(uint256 => Program) private _programs;
    mapping(uint256 => mapping(address => mapping(address => Grant))) public auditorGrants; // programId => buyer => auditor

    event ProgramCreated(uint256 indexed programId, address indexed supplier, uint64 deadline, uint8 tierCount);
    event BuyerAdded(uint256 indexed programId, address indexed buyer);
    event VolumeSubmitted(uint256 indexed programId, address indexed buyer, bytes32 volumeHandle, bytes32 rebateHandle);
    event Finalized(uint256 indexed programId, bytes32 totalHandle);
    event TotalRevealed(uint256 indexed programId, uint64 total);
    event AuditorGranted(uint256 indexed programId, address indexed buyer, address indexed auditor, uint64 validUntil);
    event AuditorRevoked(uint256 indexed programId, address indexed buyer, address indexed auditor);
    event RebatePaid(uint256 indexed programId, address indexed buyer, address indexed token, bytes32 rebateHandle);

    // ---------------------------------------------------------------------------------------------
    // Supplier side
    // ---------------------------------------------------------------------------------------------

    /// @notice Create a rebate programme.
    /// @param deadline Unix timestamp after which volumes can no longer be submitted.
    /// @param rates Encrypted tier rates in basis points, ascending tiers.
    /// @param mins Encrypted tier minimum volumes (cents), ascending tiers.
    /// @param rateProofs One FHE input proof per rate.
    /// @param minProofs One FHE input proof per minimum volume. Every encrypted value carries its own
    ///        proof, produced for THIS contract and msg.sender.
    function createProgram(
        uint64 deadline,
        externalEuint64[] calldata rates,
        externalEuint64[] calldata mins,
        bytes[] calldata rateProofs,
        bytes[] calldata minProofs
    ) external returns (uint256 programId) {
        uint256 n = rates.length;
        require(n > 0 && n <= MAX_TIERS, "Sotto: bad tier count");
        require(mins.length == n && rateProofs.length == n && minProofs.length == n, "Sotto: length mismatch");
        require(deadline > block.timestamp, "Sotto: deadline in past");

        programId = programCount++;
        Program storage p = _programs[programId];
        p.supplier = msg.sender;
        p.deadline = deadline;
        p.tierCount = uint8(n);

        for (uint256 i = 0; i < n; i++) {
            euint64 rate = FHE.fromExternal(rates[i], rateProofs[i]);
            euint64 minVol = FHE.fromExternal(mins[i], minProofs[i]);
            p.tierRateBps.push(rate);
            p.tierMinVolume.push(minVol);
            FHE.allowThis(rate);
            FHE.allowThis(minVol);
        }

        emit ProgramCreated(programId, msg.sender, deadline, uint8(n));
    }

    /// @notice Register a buyer (distributor) that may submit a volume.
    function addBuyer(uint256 programId, address buyer) external {
        Program storage p = _programs[programId];
        require(msg.sender == p.supplier, "Sotto: only supplier");
        require(!p.buyerData[buyer].joined, "Sotto: buyer exists");
        p.buyerData[buyer].joined = true;
        p.buyers.push(buyer);
        emit BuyerAdded(programId, buyer);
    }

    /// @notice Grant an auditor read access to one buyer's rebate until `validUntil`.
    /// @dev Only the buyer itself can open its own rebate to someone else. The supplier can never grant
    ///      access to a buyer's rebate. On-chain this records the grant window; the encrypted ACL
    ///      permission itself is permanent on FHEVM, so expiry is enforced by the Sotto API layer
    ///      (see DECISIONS.md, D8).
    function grantAuditor(uint256 programId, address buyer, address auditor, uint64 validUntil) external {
        require(msg.sender == buyer, "Sotto: only the buyer");
        Program storage p = _programs[programId];
        require(p.buyerData[buyer].computed, "Sotto: rebate not computed");
        require(auditor != address(0), "Sotto: no auditor");
        require(validUntil > block.timestamp, "Sotto: grant in past");
        auditorGrants[programId][buyer][auditor] = Grant({ auditor: auditor, validUntil: validUntil });
        FHE.allow(p.buyerData[buyer].rebate, auditor);
        emit AuditorGranted(programId, buyer, auditor, validUntil);
    }

    /// @notice Revoke an auditor grant. Only the buyer can revoke (applied from now on; see grantAuditor).
    function revokeAuditor(uint256 programId, address buyer, address auditor) external {
        require(msg.sender == buyer, "Sotto: only the buyer");
        auditorGrants[programId][buyer][auditor].validUntil = 0;
        emit AuditorRevoked(programId, buyer, auditor);
    }

    /// @notice Pay one buyer's rebate in a confidential token (e.g. ConfidentialUSDMock).
    /// @dev The rebate ciphertext is handed to the token as a transient permission, so the amount is never
    ///      decrypted anywhere on the way. Sotto must hold enough of that token (the supplier funds it first).
    ///      If the balance is short the token transfers zero, which the buyer can detect by decrypting its balance.
    ///      Anyone may trigger the payment for a buyer with a computed rebate, once.
    function payRebate(uint256 programId, address buyer, address token) external {
        Program storage p = _programs[programId];
        Buyer storage b = p.buyerData[buyer];
        require(msg.sender == p.supplier, "Sotto: only supplier");
        require(b.computed, "Sotto: rebate not computed");
        require(!b.paid, "Sotto: already paid");
        require(token != address(0), "Sotto: no token");
        b.paid = true;
        b.paidToken = token;
        euint64 rebate = FHE.allowTransient(b.rebate, token);
        IConfidentialToken(token).confidentialTransfer(buyer, rebate);
        emit RebatePaid(programId, buyer, token, FHE.toBytes32(b.rebate));
    }

    // ---------------------------------------------------------------------------------------------
    // Buyer side
    // ---------------------------------------------------------------------------------------------

    /// @notice Submit the buyer's volume encrypted. Only the buyer itself can submit, and only once.
    /// @dev The FHE input proof binds the ciphertext to msg.sender and to this contract, so the volume
    ///      cannot be submitted on someone else's behalf or replayed into another contract.
    function submitVolume(uint256 programId, externalEuint64 volume, bytes calldata proof) external {
        Program storage p = _programs[programId];
        Buyer storage b = p.buyerData[msg.sender];
        require(b.joined, "Sotto: not a buyer");
        require(!b.computed, "Sotto: already submitted");
        require(block.timestamp <= p.deadline, "Sotto: closed");

        b.volume = FHE.fromExternal(volume, proof);
        FHE.allowThis(b.volume);

        euint64 rebate = _computeRebate(p, b.volume);
        b.rebate = rebate;
        b.computed = true;
        FHE.allowThis(b.rebate);
        FHE.allow(b.rebate, msg.sender);

        p.totalRebate = FHE.add(p.totalRebate, rebate);
        FHE.allowThis(p.totalRebate);

        emit VolumeSubmitted(programId, msg.sender, FHE.toBytes32(b.volume), FHE.toBytes32(b.rebate));
    }

    /// @dev Highest applicable tier wins: start at tier 0 and raise the rate for every tier whose
    ///      minimum is reached. All comparisons and the multiplication happen on ciphertext.
    function _computeRebate(Program storage p, euint64 volume) private returns (euint64) {
        uint256 n = p.tierCount;
        euint64 rate = p.tierRateBps[0];
        for (uint256 i = 1; i < n; i++) {
            ebool reached = FHE.ge(volume, p.tierMinVolume[i]);
            rate = FHE.select(reached, p.tierRateBps[i], rate);
        }
        // rebate = volume * rateBps / 10_000   (volume <= 1e15, rate <= 1e4 -> no 64-bit overflow)
        euint64 product = FHE.mul(volume, rate);
        euint64 rebate = FHE.div(product, 10_000);
        // Out-of-range volumes earn nothing instead of reverting (the value is encrypted).
        ebool inRange = FHE.le(volume, MAX_VOLUME);
        return FHE.select(inRange, rebate, FHE.asEuint64(0));
    }

    // ---------------------------------------------------------------------------------------------
    // Reveal only the total
    // ---------------------------------------------------------------------------------------------

    /// @notice After the deadline, make the programme total publicly decryptable. Anyone can call.
    function finalize(uint256 programId) external {
        Program storage p = _programs[programId];
        require(block.timestamp > p.deadline, "Sotto: not closed");
        require(!p.finalized, "Sotto: finalized");
        p.finalized = true;
        bytes32 handle = FHE.toBytes32(p.totalRebate);
        p.revealedHandle = handle;
        FHE.makePubliclyDecryptable(p.totalRebate);
        emit Finalized(programId, handle);
    }

    /// @notice Store the publicly decrypted total after verifying the KMS signature over the handle.
    function revealTotal(uint256 programId, uint64 total, bytes calldata decryptionProof) external {
        Program storage p = _programs[programId];
        require(p.finalized && !p.revealed, "Sotto: not revealable");
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = p.revealedHandle;
        FHE.checkSignatures(handles, abi.encode(total), decryptionProof);
        p.revealed = true;
        p.revealedTotal = total;
        emit TotalRevealed(programId, total);
    }

    // ---------------------------------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------------------------------

    function getProgram(uint256 programId)
        external
        view
        returns (address supplier, uint64 deadline, uint8 tierCount, bool finalized, bool revealed, uint64 revealedTotal, uint256 buyerCount, bytes32 totalHandle)
    {
        Program storage p = _programs[programId];
        return (p.supplier, p.deadline, p.tierCount, p.finalized, p.revealed, p.revealedTotal, p.buyers.length, FHE.toBytes32(p.totalRebate));
    }

    function getBuyer(uint256 programId, address buyer)
        external
        view
        returns (bool joined, bool computed, bytes32 volumeHandle, bytes32 rebateHandle, bool paid, address paidToken)
    {
        Buyer storage b = _programs[programId].buyerData[buyer];
        return (b.joined, b.computed, FHE.toBytes32(b.volume), FHE.toBytes32(b.rebate), b.paid, b.paidToken);
    }

    function getBuyers(uint256 programId) external view returns (address[] memory) {
        return _programs[programId].buyers;
    }

    function isGrantActive(uint256 programId, address buyer, address auditor) external view returns (bool) {
        Grant storage g = auditorGrants[programId][buyer][auditor];
        return g.validUntil > block.timestamp;
    }
}
