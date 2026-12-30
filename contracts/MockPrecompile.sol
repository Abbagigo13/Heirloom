// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

contract MockPrecompile {
    bool public valid;

    constructor(bool valid_) {
        valid = valid_;
    }

    fallback() external payable {
        if (valid) {
            assembly {
                mstore(0, 1)
                return(0, 32)
            }
        }
        assembly {
            mstore(0, 0)
            return(0, 32)
        }
    }

    receive() external payable {}
}
