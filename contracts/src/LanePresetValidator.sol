// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IOpenFourPresetValidator} from "./openfour/IOpenFourPresetValidator.sol";
import {OpenFourTypes} from "./openfour/OpenFourTypes.sol";
import {LaneTradeModule} from "./LaneTradeModule.sol";

/// @title LanePresetValidator
/// @notice Checks what no single module can see when a launch with a lane is created.
contract LanePresetValidator is IOpenFourPresetValidator {
    /// @notice The only passes this preset accepts. A creator's own contract could hand them to friends.
    address public immutable passes;
    /// @notice The longest a launch may stay shut to everyone else, in seconds.
    uint256 public immutable longestLane;

    constructor(address passes_, uint256 longestLane_) {
        require(passes_.code.length > 0 && longestLane_ > 0, "Lane: bad setup");
        passes = passes_;
        longestLane = longestLane_;
    }

    function validate(uint256, OpenFourTypes.TokenInitParams calldata p) external view override {
        require(bytes(p.name).length > 0 && bytes(p.symbol).length > 0, "Lane: no name");
        require(p.saleAmount > 0 && p.saleAmount <= p.maxSupply, "Lane: bad sale amount");
        require(p.raiseAmount > 0 && p.quoteAsset != address(0), "Lane: bad raise");
        require(p.customDataParams.length == 0, "Lane: customDataParams not empty");
        LaneTradeModule.Config memory lane = abi.decode(p.tradeParams, (LaneTradeModule.Config));
        require(lane.passes == passes, "Lane: unknown passes contract");
        require(lane.laneSeconds <= longestLane, "Lane: too long");
        // The smallest crowd the lane accepts must fit in the sale, or fewer passes than that could buy all of it.
        require(lane.maxPerPass <= p.saleAmount / lane.minCrowd, "Lane: too much for one pass");
    }
}
