// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import {SemaphoreVerifier} from "@semaphore-protocol/contracts/base/SemaphoreVerifier.sol";
import {InternalLeanIMT, LeanIMTData} from "@zk-kit/lean-imt.sol/InternalLeanIMT.sol";
import {IPasses} from "./IPasses.sol";

/// @title Passes
/// @notice A wallet that is on a list takes one pass, in public. Later any other wallet can show "I hold one of the
///         passes of this list" without showing which one.
/// @dev Nobody owns this contract and it has no settings. A list is named by the Merkle root of its wallets (leaves
///      as in OpenZeppelin's StandardMerkleTree), so whoever relies on a list picks the root, and anyone can rebuild
///      the list and compare. The proof is a Semaphore v4 proof, checked by Semaphore's own verifier.
contract Passes is IPasses {
    using InternalLeanIMT for LeanIMTData;

    /// @param crowd How many passes were in the tree when it had this root.
    /// @param since When the tree got this root.
    struct Snapshot {
        uint64 crowd;
        uint64 since;
    }

    /// @notice A pass can be used this long after it was taken. Without the wait, a pass taken at 12:00 and a purchase
    ///         at 12:01 would tell everyone who bought.
    uint256 public constant REST = 1 hours;
    /// @notice Tree depth of the circuit: at most 65,536 passes for each list.
    uint256 public constant DEPTH = 16;

    SemaphoreVerifier public immutable verifier;
    mapping(uint256 list => LeanIMTData) private trees;
    mapping(uint256 list => uint256[]) private commitments;
    mapping(uint256 list => mapping(address wallet => bool)) public taken;
    mapping(uint256 list => mapping(uint256 root => Snapshot)) public snapshots;

    constructor(SemaphoreVerifier verifier_) {
        verifier = verifier_;
    }

    /// @inheritdoc IPasses
    function take(uint256 list, uint256 commitment, bytes32[] calldata path) external {
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(msg.sender))));
        if (!MerkleProof.verifyCalldata(path, bytes32(list), leaf)) revert NotOnList();
        if (taken[list][msg.sender]) revert AlreadyTaken();
        taken[list][msg.sender] = true;

        if (commitments[list].length == 1 << DEPTH) revert ListFull();
        commitments[list].push(commitment);
        uint256 crowd = commitments[list].length;
        uint256 root = trees[list]._insert(commitment);
        snapshots[list][root] = Snapshot(uint64(crowd), uint64(block.timestamp));
        emit PassTaken(list, msg.sender, commitment, crowd, root);
    }

    /// @inheritdoc IPasses
    function crowdOf(uint256 list) external view returns (uint256) {
        return commitments[list].length;
    }

    /// @inheritdoc IPasses
    function passesOf(uint256 list) external view returns (uint256[] memory) {
        return commitments[list];
    }

    /// @inheritdoc IPasses
    function check(uint256 list, address holder, uint256 scope, uint256 minCrowd, Proof calldata proof) external view {
        Snapshot memory s = snapshots[list][proof.root];
        if (s.crowd == 0) revert UnknownRoot();
        if (s.crowd < minCrowd) revert CrowdTooSmall(s.crowd, minCrowd);
        if (block.timestamp < s.since + REST) revert StillResting(s.since + REST);
        uint256[8] calldata p = proof.points;
        bool ok = verifier.verifyProof(
            [p[0], p[1]],
            [[p[2], p[3]], [p[4], p[5]]],
            [p[6], p[7]],
            [proof.root, proof.nullifier, _signal(uint160(holder)), _signal(scope)],
            DEPTH
        );
        if (!ok) revert BadProof();
    }

    /// @dev How Semaphore turns a message or a scope into a public signal.
    function _signal(uint256 x) private pure returns (uint256) {
        return uint256(keccak256(abi.encodePacked(x))) >> 8;
    }
}
