// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ConfidentialUSDMock} from "./ConfidentialUSDMock.sol";

/// Isolated rehearsal. Never reads or modifies a Sotto programme.
/// The supplier seals two rates and their breakpoint. The issuer seals three synthetic examples.
/// Public choices and known fixtures allow inference. No customer data belongs here.
contract SottoPlayground is ZamaMultiChainConfig {
    address public immutable supplier;
    address public immutable issuer;
    ConfidentialUSDMock public immutable asset;
    bool public priced;
    bool public certified;
    euint64[3] private schedule;
    euint64[3] private volumes;

    struct Trial {
        uint8 sample;
        euint64 earned;
        euint64 sent;
    }
    mapping(address => Trial) private trials;
    event Accepted(address indexed buyer, uint8 sample);
    event Claimed(address indexed buyer);

    constructor(address signer) {
        require(block.chainid == 97 || block.chainid == 31337, "testnet only");
        require(signer != address(0) && signer != msg.sender, "independent issuer");
        supplier = msg.sender;
        issuer = signer;
        asset = new ConfidentialUSDMock();
    }

    function seal(bool sales, externalEuint64[3] calldata inputs, bytes[3] calldata proofs) external {
        if (sales) {
            require(msg.sender == issuer && !certified, "issuer only or sealed");
            certified = true;
        } else {
            require(msg.sender == supplier && !priced, "supplier only or sealed");
            priced = true;
        }
        for (uint256 i; i < 3; ++i) {
            euint64 value = FHE.fromExternal(inputs[i], proofs[i]);
            // Bound samples to $100,000 and rates to 100% before multiplying cents.
            uint64 limit = sales || i == 2 ? 10_000_000 : 10_000;
            value = FHE.select(FHE.le(value, limit), value, FHE.asEuint64(0));
            FHE.allowThis(value);
            if (sales) volumes[i] = value;
            else schedule[i] = value;
        }
    }

    function accept(uint8 sample) external {
        require(priced && certified, "not ready");
        require(sample >= 1 && sample <= 3, "invalid sample");
        Trial storage t = trials[msg.sender];
        require(t.sample == 0, "already accepted");
        t.sample = sample;
        euint64 sales = volumes[sample - 1];
        euint64 rate = FHE.select(FHE.ge(sales, schedule[2]), schedule[1], schedule[0]);
        t.earned = FHE.div(FHE.mul(sales, rate), 10000);
        FHE.allowThis(t.earned);
        FHE.allow(t.earned, msg.sender);
        emit Accepted(msg.sender, sample);
    }

    function claim() external {
        Trial storage t = trials[msg.sender];
        require(t.sample != 0, "accept first");
        require(!FHE.isInitialized(t.sent), "already claimed");
        // One fixed mock reserve per buyer. No treasury, approvals or payable functions.
        uint256 id = uint256(uint160(msg.sender));
        asset.fund(id, 10_000_000);
        t.sent = asset.pay(id, msg.sender, FHE.allowTransient(t.earned, address(asset)));
        FHE.allowThis(t.sent);
        FHE.allow(t.sent, msg.sender);
        emit Claimed(msg.sender);
    }

    function trial(address buyer) external view returns (uint8 sample, bytes32 earned, bytes32 sent) {
        Trial storage t = trials[buyer];
        return (t.sample, FHE.toBytes32(t.earned), FHE.toBytes32(t.sent));
    }
}
