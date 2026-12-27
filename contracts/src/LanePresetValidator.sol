// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IOpenFourPresetValidator} from "./openfour/IOpenFourPresetValidator.sol";
import {OpenFourTypes} from "./openfour/OpenFourTypes.sol";
import {LaneTradeModule} from "./LaneTradeModule.sol";

/// @title LanePresetValidator
/// @notice Checks what no single module can see when a launch with a lane is created.
contract LanePresetValidator is IOpenFourPresetValidator {
    function validate(uint256, OpenFourTypes.TokenInitParams calldata p) external pure override {
        require(bytes(p.name).length > 0 && bytes(p.symbol).length > 0, "Lane: no name");
        require(p.saleAmount > 0 && p.saleAmount <= p.maxSupply, "Lane: bad sale amount");
        require(p.raiseAmount > 0 && p.quoteAsset != address(0), "Lane: bad raise");
        require(p.customDataParams.length == 0, "Lane: customDataParams not empty");
        // The smallest crowd the lane accepts must fit in the sale, or the first few passes could buy all of it.
        LaneTradeModule.Config memory lane = abi.decode(p.tradeParams, (LaneTradeModule.Config));
        require(lane.maxPerPass <= p.saleAmount / lane.minCrowd, "Lane: too much for one pass");
    }
}
