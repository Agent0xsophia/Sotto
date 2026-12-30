// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint64, ebool, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

import {ConfidentialUSDMock} from "./ConfidentialUSDMock.sol";

/// @title Sotto - confidential volume rebates
/// @notice Suppliers publish rebate programmes with encrypted tiers. Trusted issuers submit sales
///         volume encrypted, and buyers accept the record. The contract computes each buyer's rebate on ciphertext and only the
///         programme total is ever revealed. Individual volumes and rebates stay encrypted.
/// @dev One deployment serves many suppliers (any address can create a programme).
contract Sotto is ZamaMultiChainConfig {
    ConfidentialUSDMock public immutable asset;
    event AssetCreated(address asset);
    constructor() {
        asset = new ConfidentialUSDMock();
        emit AssetCreated(address(asset));
    }

    uint8 public constant MAX_TIERS = 8;
    /// @notice Volumes are in whole currency units scaled by 100 (cents), rebates in the same unit.
    uint64 public constant MAX_VOLUME = 10_000_000_000_000; // $100B, at most 128 buyers

    struct Grant {
        address auditor;
        uint64 validUntil;
    }

    struct Buyer {
        bool joined;
        bool computed;
        bool attempted;
        bytes32 record;
        euint64 outstanding;
        euint64 volume;
        euint64 rebate;
    }

    struct Program {
        address supplier;
        address issuer;
        bool publish;
        uint64 submissions;
        uint64 funded;
        ebool valid;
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

    mapping(address => mapping(bytes32 => bool)) public usedRecord;
    mapping(address => mapping(bytes32 => bool)) private usedInput;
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
    event SettlementAttempt(uint256 indexed programId, address indexed buyer);
    event Certified(uint256 indexed programId, address indexed buyer, bytes32 record);
    event Funded(uint256 indexed programId, uint64 cents);

    // ---------------------------------------------------------------------------------------------
    // Supplier side
    // ---------------------------------------------------------------------------------------------

    /// @notice Create a rebate programme.
    /// @param issuer Trusted seller of record or independent accounting service.
    /// @param publish Allow public release only at three or more accepted records.
    /// @param deadline Unix timestamp after which volumes can no longer be submitted.
    /// @param rates Encrypted tier rates in basis points, ascending tiers.
    /// @param mins Encrypted tier minimum volumes (cents), ascending tiers.
    /// @param rateProofs One FHE input proof per rate.
    /// @param minProofs One FHE input proof per minimum volume. Every encrypted value carries its own
    ///        proof, produced for THIS contract and msg.sender.
    function createProgram(
        address issuer, bool publish, uint64 deadline,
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
        require(issuer != address(0) && issuer != msg.sender, "Sotto: invalid issuer");
        p.supplier = msg.sender;
        p.issuer = issuer;
        p.publish = publish;
        p.valid = FHE.asEbool(true);
        p.deadline = deadline;
        p.tierCount = uint8(n);

        for (uint256 i = 0; i < n; i++) {
            euint64 rate = FHE.fromExternal(rates[i], rateProofs[i]);
            euint64 minVol = FHE.fromExternal(mins[i], minProofs[i]);
            p.valid = FHE.and(p.valid, FHE.and(FHE.le(rate, 10000), FHE.le(minVol, MAX_VOLUME)));
            if (i > 0) p.valid = FHE.and(p.valid, FHE.gt(minVol, p.tierMinVolume[i-1]));
            p.tierRateBps.push(rate);
            p.tierMinVolume.push(minVol);
            FHE.allowThis(rate);
            FHE.allowThis(minVol);
        }

        FHE.allowThis(p.valid);
        emit ProgramCreated(programId, msg.sender, deadline, uint8(n));
    }

    /// @notice Register a buyer (distributor) that may submit a volume.
    function addBuyer(uint256 programId, address buyer) external {
        Program storage p = _programs[programId];
        require(msg.sender == p.supplier, "Sotto: only supplier");
        require(block.timestamp <= p.deadline, "Sotto: closed");
        require(buyer != address(0) && buyer != p.supplier && buyer != p.issuer, "Sotto: invalid buyer");
        require(p.buyers.length < 128, "Sotto: buyer cap");
        require(!p.buyerData[buyer].joined, "Sotto: buyer exists");
        p.buyerData[buyer].joined = true;
        p.buyers.push(buyer);
        emit BuyerAdded(programId, buyer);
    }

    /// @notice Permanently share the rebate. validUntil limits listing in the application only.
    /// @dev Only the buyer itself can open its own rebate to someone else. The supplier can never grant
    ///      access to a buyer's rebate. On-chain this records the grant window; the encrypted ACL
    ///      permission itself is permanent on FHEVM. The app checks the listing window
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

    /// @notice Remove the app listing only. Existing ciphertext decryption permission is permanent.
    function revokeAuditor(uint256 programId, address buyer, address auditor) external {
        require(msg.sender == buyer, "Sotto: only the buyer");
        auditorGrants[programId][buyer][auditor].validUntil = 0;
        emit AuditorRevoked(programId, buyer, auditor);
    }

    function policy(uint256 id) external view returns (address issuer, bool publish, uint64 submissions, uint64 funded) {
        Program storage p = _programs[id];
        return (p.issuer, p.publish, p.submissions, p.funded);
    }

    function fund(uint256 id, uint64 cents) external {
        Program storage p = _programs[id];
        require(msg.sender == p.supplier, "Sotto: only supplier");
        require(cents > 0, "Sotto: zero funding");
        p.funded += cents;
        asset.fund(id, cents);
        emit Funded(id, cents);
    }

    // A transaction is an attempt. Only the buyer can decrypt the remaining debt.
    function payRebate(uint256 programId, address buyer, address token) external {
        Program storage p = _programs[programId];
        Buyer storage b = p.buyerData[buyer];
        require(msg.sender == p.supplier, "Sotto: only supplier");
        require(token == address(asset), "Sotto: wrong asset");
        require(p.finalized && b.computed, "Sotto: not payable");
        require(p.funded > 0, "Sotto: unfunded");
        euint64 sent = asset.pay(programId, buyer, FHE.allowTransient(b.outstanding, token));
        b.outstanding = FHE.sub(b.outstanding, sent);
        FHE.allowThis(b.outstanding);
        FHE.allow(b.outstanding, buyer);
        b.attempted = true;
        emit SettlementAttempt(programId, buyer);
    }

    // The issuer signs this transaction with its wallet. The buyer cannot substitute another amount.
    function certify(uint256 id, address buyer, bytes32 record, externalEuint64 volume, bytes calldata proof) external {
        Program storage p = _programs[id];
        require(msg.sender == p.issuer, "Sotto: only issuer");
        require(block.timestamp <= p.deadline, "Sotto: closed");
        Buyer storage b = p.buyerData[buyer];
        require(b.joined && b.record == bytes32(0), "Sotto: unavailable buyer");
        require(record != bytes32(0) && !usedRecord[msg.sender][record], "Sotto: duplicate record");
        require(proof.length > 0 && !usedInput[msg.sender][externalEuint64.unwrap(volume)], "Sotto: reused input");
        usedRecord[msg.sender][record] = true;
        usedInput[msg.sender][externalEuint64.unwrap(volume)] = true;
        b.record = record;
        b.volume = FHE.fromExternal(volume, proof);
        FHE.allowThis(b.volume);
        emit Certified(id, buyer, record);
    }

    function recordOf(uint256 id, address buyer) external view returns (bytes32 record, bytes32 outstanding) {
        Buyer storage b = _programs[id].buyerData[buyer];
        return (b.record, FHE.toBytes32(b.outstanding));
    }

    function acceptRecord(uint256 programId, bytes32 record) external {
        Program storage p = _programs[programId];
        Buyer storage b = p.buyerData[msg.sender];
        require(block.timestamp <= p.deadline, "Sotto: closed");
        require(b.joined, "Sotto: not a buyer");
        require(!b.computed, "Sotto: already submitted");
        require(record != bytes32(0) && b.record == record, "Sotto: wrong record");
        p.submissions++;
        euint64 rebate = _computeRebate(p, b.volume);
        b.rebate = rebate;
        b.outstanding = rebate;
        b.computed = true;
        FHE.allowThis(b.rebate);
        FHE.allow(b.rebate, msg.sender);

        p.totalRebate = FHE.add(p.totalRebate, rebate);
        FHE.allowThis(p.totalRebate);

        emit VolumeSubmitted(programId, msg.sender, FHE.toBytes32(b.volume), FHE.toBytes32(b.rebate));
    }

    /// @dev Highest applicable tier wins: start at zero and raise the rate for every tier whose
    ///      minimum is reached. All comparisons and the multiplication happen on ciphertext.
    function _computeRebate(Program storage p, euint64 volume) private returns (euint64) {
        uint256 n = p.tierCount;
        euint64 rate = FHE.asEuint64(0);
        for (uint256 i = 0; i < n; i++) {
            ebool reached = FHE.ge(volume, p.tierMinVolume[i]);
            rate = FHE.select(reached, p.tierRateBps[i], rate);
        }
        // rebate = volume * rateBps / 10_000   (volume <= 1e13, rate <= 1e4 -> no 64-bit overflow)
        ebool valid = FHE.and(p.valid, FHE.le(volume, MAX_VOLUME));
        euint64 product = FHE.mul(FHE.select(valid, volume, FHE.asEuint64(0)), rate);
        return FHE.div(product, 10_000);
    }

    // ---------------------------------------------------------------------------------------------
    // Reveal only the total
    // ---------------------------------------------------------------------------------------------

    /// @notice Close and release only opted-in aggregates with at least three accepted records.
    function finalize(uint256 programId) external {
        Program storage p = _programs[programId];
        require(block.timestamp > p.deadline, "Sotto: not closed");
        require(!p.finalized, "Sotto: finalized");
        require(p.supplier != address(0), "Sotto: unknown");
        p.finalized = true;
        if (!p.publish || p.submissions < 3) {
            emit Finalized(programId, bytes32(0));
            return;
        }
        bytes32 handle = FHE.toBytes32(p.totalRebate);
        p.revealedHandle = handle;
        FHE.makePubliclyDecryptable(p.totalRebate);
        emit Finalized(programId, handle);
    }

    /// @notice Store the publicly decrypted total after verifying the KMS signature over the handle.
    function revealTotal(uint256 programId, uint64 total, bytes calldata decryptionProof) external {
        Program storage p = _programs[programId];
        require(p.finalized && p.revealedHandle != bytes32(0) && !p.revealed, "Sotto: not revealable");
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
        returns (bool joined, bool computed, bytes32 volumeHandle, bytes32 rebateHandle, bool attempted, address token)
    {
        Buyer storage b = _programs[programId].buyerData[buyer];
        return (b.joined, b.computed, FHE.toBytes32(b.volume), FHE.toBytes32(b.rebate), b.attempted, address(asset));
    }

    function getBuyers(uint256 programId) external view returns (address[] memory) {
        return _programs[programId].buyers;
    }

    function isGrantActive(uint256 programId, address buyer, address auditor) external view returns (bool) {
        Grant storage g = auditorGrants[programId][buyer][auditor];
        return g.validUntil > block.timestamp;
    }
}
