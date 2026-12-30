// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import {SemaphoreVerifier} from "@semaphore-protocol/contracts/base/SemaphoreVerifier.sol";
import {PoseidonT3} from "poseidon-solidity/PoseidonT3.sol";
import {IPasses} from "./IPasses.sol";

/// @title Passes
/// @notice A wallet that is on a list takes one pass, in public. Later any other wallet can show "I hold one of the
///         passes of this list" without showing which one.
/// @dev Nobody owns this contract and it has no settings. A list is named by the Merkle root of its wallets (leaves
///      as in OpenZeppelin's StandardMerkleTree), so whoever relies on a list picks the root, and anyone can rebuild
///      the list and compare. The proof is a Semaphore v4 proof, checked by Semaphore's own verifier.
///
///      The passes of a list sit in a full binary tree of depth DEPTH: every pass is DEPTH levels below the root, and an
///      empty place holds 0 (with the hash of two empty halves above it). Semaphore's circuit accepts paths shorter than
///      DEPTH. In a tree that keeps passes at different depths, a wallet could take the root of a small tree of passes
///      of its own as its one pass, and every pass under it would prove membership through it. Here a proof has to climb
///      all DEPTH levels from a pass, so nothing can hang below one.
contract Passes is IPasses {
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
    uint256 private constant FIELD = 21888242871839275222246405745257275088548364400416034343698204186575808495617;

    SemaphoreVerifier public immutable verifier;
    /// @dev For each level of a list's tree, the left-hand node on the path of the newest pass.
    mapping(uint256 list => uint256[DEPTH]) private edges;
    mapping(uint256 list => uint256[]) private commitments;
    mapping(uint256 list => mapping(uint256 commitment => bool)) private inTree;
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
        if (commitment == 0 || commitment >= FIELD) revert BadCommitment();
        if (inTree[list][commitment]) revert AlreadyInTree();
        uint256 index = commitments[list].length;
        if (index == 1 << DEPTH) revert ListFull();
        taken[list][msg.sender] = true;
        inTree[list][commitment] = true;
        commitments[list].push(commitment);

        uint256 node = commitment;
        uint256[DEPTH] storage edge = edges[list];
        for (uint256 level; level < DEPTH; ++level) {
            if ((index >> level) & 1 == 0) {
                edge[level] = node;
                node = PoseidonT3.hash([node, _empty(level)]);
            } else {
                node = PoseidonT3.hash([edge[level], node]);
            }
        }
        snapshots[list][node] = Snapshot(uint64(index + 1), uint64(block.timestamp));
        emit PassTaken(list, msg.sender, commitment, index + 1, node);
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

    /// @dev The node of an empty subtree whose leaves are `level` levels below it: 0, and then Poseidon(z, z).
    function _empty(uint256 level) private pure returns (uint256) {
        if (level < 8) {
            if (level < 4) {
                if (level == 0) return 0;
                if (level == 1) return 0x2098f5fb9e239eab3ceac3f27b81e481dc3124d55ffed523a839ee8446b64864;
                if (level == 2) return 0x1069673dcdb12263df301a6ff584a7ec261a44cb9dc68df067a4774460b1f1e1;
                return 0x18f43331537ee2af2e3d758d50f72106467c6eea50371dd528d57eb2b856d238;
            }
            if (level == 4) return 0x07f9d837cb17b0d36320ffe93ba52345f1b728571a568265caac97559dbc952a;
            if (level == 5) return 0x2b94cf5e8746b3f5c9631f4c5df32907a699c58c94b2ad4d7b5cec1639183f55;
            if (level == 6) return 0x2dee93c5a666459646ea7d22cca9e1bcfed71e6951b953611d11dda32ea09d78;
            return 0x078295e5a22b84e982cf601eb639597b8b0515a88cb5ac7fa8a4aabe3c87349d;
        }
        if (level < 12) {
            if (level == 8) return 0x2fa5e5f18f6027a6501bec864564472a616b2e274a41211a444cbe3a99f3cc61;
            if (level == 9) return 0x0e884376d0d8fd21ecb780389e941f66e45e7acce3e228ab3e2156a614fcd747;
            if (level == 10) return 0x1b7201da72494f1e28717ad1a52eb469f95892f957713533de6175e5da190af2;
            return 0x1f8d8822725e36385200c0b201249819a6e6e1e4650808b5bebc6bface7d7636;
        }
        if (level == 12) return 0x2c5d82f66c914bafb9701589ba8cfcfb6162b0a12acf88a8d0879a0471b5f85a;
        if (level == 13) return 0x14c54148a0940bb820957f5adf3fa1134ef5c4aaa113f4646458f270e0bfbfd0;
        if (level == 14) return 0x190d33b12f986f961e10c0ee44d8b9af11be25588cad89d416118e4bf4ebe80c;
        return 0x22f98aa9ce704152ac17354914ad73ed1167ae6596af510aa5b3649325e06c92;
    }
}
