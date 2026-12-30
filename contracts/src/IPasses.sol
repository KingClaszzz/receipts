// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IPasses
/// @notice All another contract needs to accept a pass: call `check`, then remember the nullifier.
interface IPasses {
    /// @param root The tree of passes the proof was made against.
    /// @param nullifier The same for every proof one pass makes for one scope. Whoever accepts the pass has to remember
    ///        it and refuse it the second time.
    /// @param points The packed Groth16 proof.
    struct Proof {
        uint256 root;
        uint256 nullifier;
        uint256[8] points;
    }

    error NotOnList();
    error AlreadyTaken();
    error BadCommitment();
    error AlreadyInTree();
    error ListFull();
    error UnknownRoot();
    error CrowdTooSmall(uint256 crowd, uint256 needed);
    error StillResting(uint256 usableAt);
    error BadProof();

    event PassTaken(uint256 indexed list, address indexed wallet, uint256 commitment, uint256 crowd, uint256 root);

    /// @notice Take the pass of the calling wallet.
    /// @param list Merkle root of the wallets on the list.
    /// @param commitment Public half of the pass. Only the holder knows the secret behind it.
    /// @param path Merkle proof that the calling wallet is on the list.
    function take(uint256 list, uint256 commitment, bytes32[] calldata path) external;

    /// @notice How many passes of this list were taken.
    function crowdOf(uint256 list) external view returns (uint256);

    /// @notice The public halves of all passes of this list, oldest first: what a holder needs to make a proof.
    function passesOf(uint256 list) external view returns (uint256[] memory);

    /// @notice Returns if `holder` shows a valid pass, reverts with the reason if not.
    /// @param holder The wallet using the pass. The proof names it, so a copied proof is worth nothing to anyone else.
    /// @param scope What the pass is used for. One pass gives one nullifier for each scope.
    /// @param minCrowd The fewest passes the holder has to be hidden among.
    function check(uint256 list, address holder, uint256 scope, uint256 minCrowd, Proof calldata proof) external view;
}
