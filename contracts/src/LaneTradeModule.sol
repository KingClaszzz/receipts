// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Initializable} from "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import {IOpenFourTradeModule} from "./openfour/IOpenFourTradeModule.sol";
import {IOpenFourModuleSchema} from "./openfour/IOpenFourModuleSchema.sol";
import {IOpenFourToken} from "./openfour/IOpenFourToken.sol";
import {OpenFourTypes, ParamDescriptor, ModuleEncodeSchema} from "./openfour/OpenFourTypes.sol";
import {LaneDataModule} from "./LaneDataModule.sol";
import {IPasses} from "./IPasses.sol";

/// @title LaneTradeModule
/// @notice OpenFour trade module. In the first seconds of a launch only wallets that show a pass can buy, once each
///         and up to a limit. After that it is an ordinary launch, open to everyone. Selling is never restricted.
/// @dev The proof travels in the `proof` argument of `buy`. LaneDataModule remembers which passes were used.
contract LaneTradeModule is Initializable, IOpenFourTradeModule, IOpenFourModuleSchema {
    error LaneNeedsPass(uint256 opensAt);
    error PassAlreadyUsed();

    /// @param passes The contract that hands out passes.
    /// @param list The list whose passes open the lane: the Merkle root of its wallets.
    /// @param laneSeconds How long the lane lasts, counted from the creation of the token.
    /// @param maxPerPass The most tokens one pass can buy in the lane.
    /// @param minCrowd The fewest passes a buyer has to be hidden among.
    struct Config {
        address passes;
        uint256 list;
        uint256 laneSeconds;
        uint256 maxPerPass;
        uint256 minCrowd;
    }

    /// @notice A crowd smaller than this says too much about who is buying.
    uint256 public constant CROWD_FLOOR = 10;
    uint256 private constant PROOF_BYTES = 320;

    address public boundToken;
    address public fourCore;
    Config public config;
    /// @notice When the launch opens to everyone.
    uint256 public opensAt;
    bytes private _initParams;
    string private _moduleVersion;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function init(address token, address fourCore_, bytes calldata params, string calldata moduleVersion_)
        external
        override
        initializer
    {
        require(token != address(0) && fourCore_ != address(0), "Lane: zero address");
        Config memory c = abi.decode(params, (Config));
        require(c.passes.code.length > 0, "Lane: passes is not a contract");
        require(c.list != 0, "Lane: no list");
        require(c.laneSeconds > 0, "Lane: no time");
        require(c.maxPerPass > 0, "Lane: nothing to buy");
        require(c.minCrowd >= CROWD_FLOOR, "Lane: crowd too small");
        boundToken = token;
        fourCore = fourCore_;
        config = c;
        opensAt = block.timestamp + c.laneSeconds;
        _initParams = params;
        _moduleVersion = moduleVersion_;
    }

    function descriptor() external view override returns (bytes8 tagId, string memory tag, string memory version) {
        tag = "module.trade.receipts_lane";
        return (bytes8(keccak256(bytes(tag))), tag, _moduleVersion);
    }

    function evaluate(OpenFourTypes.TradeContext calldata ctx)
        external
        view
        override
        returns (OpenFourTypes.TradeResult memory)
    {
        require(fourCore != address(0), "Lane: not initialized");
        require(ctx.token == boundToken, "Lane: wrong token");
        if (!ctx.isBuy || ctx.timestamp >= opensAt) return _allowed(type(uint256).max);
        if (ctx.proof.length != PROOF_BYTES) {
            return _refused(abi.encodeWithSelector(LaneNeedsPass.selector, opensAt));
        }

        IPasses.Proof memory pass = abi.decode(ctx.proof, (IPasses.Proof));
        if (LaneDataModule(IOpenFourToken(ctx.token).customData()).used(pass.nullifier)) {
            return _refused(abi.encodeWithSelector(PassAlreadyUsed.selector));
        }
        // The token is the scope: a pass works once for each launch, and its uses cannot be matched across launches.
        try IPasses(config.passes).check(config.list, ctx.trader, uint160(ctx.token), config.minCrowd, pass) {
            return _allowed(config.maxPerPass);
        } catch (bytes memory reason) {
            return _refused(reason);
        }
    }

    function moduleEncodeSchema() external pure override returns (ModuleEncodeSchema memory) {
        ParamDescriptor[] memory p = new ParamDescriptor[](5);
        p[0] = ParamDescriptor("passes", "address", 0, false, "Passes contract", "", "The contract that hands out passes.", "", "");
        p[1] = ParamDescriptor("list", "uint256", 0, false, "List", "", "Root of the list whose passes open the lane.", "1", "");
        p[2] = ParamDescriptor("laneSeconds", "uint256", 0, false, "Lane length (seconds)", "300", "Only passes can buy during this time.", "1", "");
        p[3] = ParamDescriptor("maxPerPass", "uint256", 18, false, "Most tokens for one pass", "", "Each pass buys once.", "", "");
        p[4] = ParamDescriptor("minCrowd", "uint256", 0, false, "Smallest crowd", "25", "How many passes a buyer has to be hidden among. At least 10.", "10", "65536");
        return ModuleEncodeSchema("trade", 1, p);
    }

    function getInitParams() external view override returns (bytes memory) {
        return _initParams;
    }

    function _allowed(uint256 maxAmount) private pure returns (OpenFourTypes.TradeResult memory) {
        return OpenFourTypes.TradeResult(true, 0, maxAmount, new OpenFourTypes.FeeTier[](0), "");
    }

    /// @dev OpenFour wants a refusal returned, not reverted. Core then reverts with `reason`.
    function _refused(bytes memory reason) private pure returns (OpenFourTypes.TradeResult memory) {
        return OpenFourTypes.TradeResult(false, 0, 0, new OpenFourTypes.FeeTier[](0), reason);
    }
}
