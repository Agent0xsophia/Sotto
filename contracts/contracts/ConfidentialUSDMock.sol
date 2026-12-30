// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint64, ebool, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title ConfidentialUSDMock - a testnet confidential stablecoin
/// @notice Balances and transfer amounts are encrypted (euint64, cents). Testnet only: wallets may mint to their own
///         address, and there is no real money behind it. Modelled on the ERC-7984 style confidential token
///         interface (encrypted balance handles, confidentiality of amounts) but deliberately minimal.
contract ConfidentialUSDMock is ZamaMultiChainConfig {
    address public immutable controller = msg.sender;
    mapping(uint256 => euint64) private reserves;

    // Demo faucet. No withdrawal or conversion to real money.
    function fund(uint256 id, uint64 cents) external {
        require(msg.sender == controller, "controller only");
        reserves[id] = FHE.add(reserves[id], cents);
        FHE.allowThis(reserves[id]);
    }

    function pay(uint256 id, address to, euint64 due) external initialized(to) returns (euint64 sent) {
        require(msg.sender == controller, "controller only");
        euint64 available = reserves[id];
        ebool fits = FHE.le(due, FHE.sub(FHE.asEuint64(type(uint64).max), _balances[to]));
        sent = FHE.select(FHE.and(fits, FHE.le(due, available)), due, FHE.asEuint64(0));
        reserves[id] = FHE.sub(available, sent);
        _balances[to] = FHE.add(_balances[to], sent);
        FHE.allowThis(reserves[id]);
        FHE.allowThis(_balances[to]);
        FHE.allow(_balances[to], to);
        FHE.allowTransient(sent, controller);
        lastPayer[to] = controller;
        emit CiphertextTransfer(controller, to, controller);
    }
    string public constant name = "Confidential USD (testnet)";
    string public constant symbol = "cUSDmock";
    uint8 public constant decimals = 2; // balances are cents

    mapping(address => euint64) private _balances;
    /// @notice The contract that last transferred ciphertext into an account, so wallets can discover it.
    mapping(address => address) public lastPayer;

    event ConfidentialTransfer(address indexed from, address indexed to);
    event Minted(address indexed to);
    event CiphertextTransfer(address indexed from, address indexed to, address indexed viaContract);

    error NotAllowed();
    error UnknownAccount();

    modifier initialized(address account) {
        if (FHE.isInitialized(_balances[account]) == false) {
            _balances[account] = FHE.asEuint64(0);
            FHE.allowThis(_balances[account]);
            FHE.allow(_balances[account], account);
        }
        _;
    }

    /// @notice Mint test tokens to `to`. Encrypted amount, encrypted balance.
    function mint(address to, externalEuint64 amount, bytes calldata inputProof) external initialized(to) {
        require(to == msg.sender, "self mint only");
        euint64 value = FHE.fromExternal(amount, inputProof);
        euint64 next = FHE.add(_balances[to], value);
        _balances[to] = FHE.select(FHE.ge(next, _balances[to]), next, _balances[to]);
        FHE.allowThis(_balances[to]);
        FHE.allow(_balances[to], to);
        emit Minted(to);
    }

    /// @notice Transfer an encrypted amount to another account.
    function confidentialTransfer(address to, externalEuint64 amount, bytes calldata inputProof) external {
        _transfer(msg.sender, to, FHE.fromExternal(amount, inputProof), false);
    }

    /// @notice Transfer a ciphertext the caller is already allowed to use. Reserve payments use pay instead.
    function confidentialTransfer(address to, euint64 amount) external {
        if (!FHE.isSenderAllowed(amount)) revert NotAllowed();
        _transfer(msg.sender, to, amount, true);
    }

    function _transfer(address from, address to, euint64 amount, bool ciphertext) internal {
        if (to == address(0)) revert UnknownAccount();
        if (!FHE.isInitialized(_balances[from])) {
            _balances[from] = FHE.asEuint64(0);
        }
        if (!FHE.isInitialized(_balances[to])) {
            _balances[to] = FHE.asEuint64(0);
        }
        ebool enough = FHE.and(FHE.le(amount, _balances[from]), FHE.ge(FHE.add(_balances[to], amount), _balances[to]));
        euint64 sent = FHE.select(enough, amount, FHE.asEuint64(0));
        _balances[from] = FHE.sub(_balances[from], sent);
        _balances[to] = FHE.add(_balances[to], sent);
        FHE.allowThis(_balances[from]);
        FHE.allowThis(_balances[to]);
        FHE.allow(_balances[from], from);
        FHE.allow(_balances[to], to);
        lastPayer[to] = ciphertext ? msg.sender : from;
        if (ciphertext) emit CiphertextTransfer(from, to, msg.sender);
        else emit ConfidentialTransfer(from, to);
    }

    /// @notice Encrypted balance handle. Only the owner may decrypt it.
    function confidentialBalanceOf(address account) external view returns (bytes32) {
        return FHE.toBytes32(_balances[account]);
    }
}
