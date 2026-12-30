// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Initializable} from "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import {IOpenFourCustomDataModule} from "./openfour/IOpenFourCustomDataModule.sol";
import {IOpenFourModuleSchema} from "./openfour/IOpenFourModuleSchema.sol";
import {IOpenFourToken} from "./openfour/IOpenFourToken.sol";
import {OpenFourTypes, ParamDescriptor, ModuleEncodeSchema} from "./openfour/OpenFourTypes.sol";
import {LaneTradeModule} from "./LaneTradeModule.sol";
import {IPasses} from "./IPasses.sol";

/// @title LaneDataModule
/// @notice OpenFour custom-data module. Remembers which passes bought in the lane, in the same transaction as the buy.
contract LaneDataModule is Initializable, IOpenFourCustomDataModule, IOpenFourModuleSchema {
    address public token;
    address public fourCore;
    mapping(uint256 nullifier => bool) public used;
    /// @notice How many passes bought in the lane, and how many tokens in all.
    uint256 public passBuys;
    uint256 public passTokens;
    string private _moduleVersion;

    error PassAlreadyUsed();

    event PassUsed(uint256 indexed nullifier, uint256 amount);

    modifier onlyFourCore() {
        require(msg.sender == fourCore, "Lane: only fourCore");
        _;
    }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function init(address token_, address fourCore_, bytes calldata params, string calldata moduleVersion_)
        external
        override
        initializer
    {
        require(token_ != address(0) && fourCore_ != address(0), "Lane: zero address");
        require(params.length == 0, "Lane: params not empty");
        token = token_;
        fourCore = fourCore_;
        _moduleVersion = moduleVersion_;
    }

    function descriptor() external view override returns (bytes8 tagId, string memory tag, string memory version) {
        tag = "module.data.receipts_lane";
        return (bytes8(keccak256(bytes(tag))), tag, _moduleVersion);
    }

    /// @dev Core has already run LaneTradeModule.evaluate with the same proof, so in the lane every buy carries a good
    ///      one. After the lane the proof argument means nothing and is ignored, as it is there.
    function afterHook(OpenFourTypes.TradeHookContext calldata ctx) external override onlyFourCore {
        require(ctx.token == token, "Lane: wrong token");
        if (!ctx.isBuy || ctx.timestamp >= LaneTradeModule(IOpenFourToken(token).tradeModule()).opensAt()) return;
        uint256 nullifier = abi.decode(ctx.proof, (IPasses.Proof)).nullifier;
        // evaluate refused a used pass already. This holds even if Core ever calls out between the two.
        if (used[nullifier]) revert PassAlreadyUsed();
        used[nullifier] = true;
        ++passBuys;
        passTokens += ctx.executedAmount;
        emit PassUsed(nullifier, ctx.executedAmount);
    }

    function onMigrate(OpenFourTypes.MigrateHookContext calldata) external override onlyFourCore {}

    function moduleEncodeSchema() external pure override returns (ModuleEncodeSchema memory) {
        return ModuleEncodeSchema("customData", 1, new ParamDescriptor[](0));
    }

    function getInitParams() external pure returns (bytes memory) {
        return "";
    }
}
