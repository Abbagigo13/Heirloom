// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

contract HeirloomVault {
    address public immutable ML_DSA_PRECOMPILE;
    address public immutable SLH_DSA_PRECOMPILE;

    bytes32 public immutable ownerKeyHash;

    bytes32 public heirKeyHash;
    uint64 public inactivityPeriod;
    uint64 public challengePeriod;
    uint64 public lastCheckIn;
    uint64 public epoch;

    struct Claim {
        bool active;
        uint64 startedAt;
        uint64 claimId;
        address payout;
        uint64 epoch;
    }

    struct Withdrawal {
        bool active;
        uint64 scheduledAt;
        uint64 nonce;
        address payable to;
        uint256 amount;
    }

    Claim public activeClaim;
    Withdrawal public pendingWithdrawal;
    mapping(uint64 => bool) public consumedOwnerNonces;
    mapping(uint64 => bool) public consumedClaimIds;

    event Deposited(address indexed from, uint256 amount);
    event CheckedIn(address indexed relayer, uint64 epoch);
    event ClaimStarted(uint64 indexed claimId, address indexed payout, uint64 epoch);
    event ClaimCancelled(uint64 indexed claimId);
    event Claimed(uint64 indexed claimId, address indexed payout, uint256 amount);
    event HeirChanged(bytes32 indexed previousHash, bytes32 indexed newHash);
    event WithdrawalScheduled(uint64 indexed nonce, address indexed to, uint256 amount, uint64 executeAfter);
    event WithdrawalCancelled(uint64 indexed nonce);
    event Withdrawn(uint64 indexed nonce, address indexed to, uint256 amount);

    error InvalidOwnerSignature();
    error InvalidHeirSignature();
    error ClaimAlreadyActive();
    error ClaimNotActive();
    error WithdrawalAlreadyPending();
    error WithdrawalNotPending();
    error VaultInactive();
    error ChallengeWindowActive();
    error WithdrawalDelayActive();
    error ClaimReplay();
    error InvalidAmount();
    error TransferFailed();

    constructor(
        bytes32 ownerKeyHash_,
        bytes32 heirKeyHash_,
        uint64 inactivityPeriod_,
        uint64 challengePeriod_,
        address mlDsaPrecompile,
        address slhDsaPrecompile
    ) {
        require(ownerKeyHash_ != bytes32(0), "invalid owner key");
        require(heirKeyHash_ != bytes32(0), "invalid heir key");
        require(inactivityPeriod_ > 0, "invalid inactivity period");
        require(challengePeriod_ > 0, "invalid challenge period");
        require(mlDsaPrecompile != address(0), "invalid ML-DSA precompile");
        require(slhDsaPrecompile != address(0), "invalid SLH-DSA precompile");

        ownerKeyHash = ownerKeyHash_;
        heirKeyHash = heirKeyHash_;
        inactivityPeriod = inactivityPeriod_;
        challengePeriod = challengePeriod_;
        ML_DSA_PRECOMPILE = mlDsaPrecompile;
        SLH_DSA_PRECOMPILE = slhDsaPrecompile;
        lastCheckIn = uint64(block.timestamp);
        epoch = 1;
    }

    receive() external payable {
        emit Deposited(msg.sender, msg.value);
    }

    function deposit() external payable {
        if (msg.value == 0) revert InvalidAmount();
        emit Deposited(msg.sender, msg.value);
    }

    function checkIn(
        bytes calldata ownerPublicKey,
        bytes calldata ownerSignature,
        uint64 nonce
    ) external {
        if (consumedOwnerNonces[nonce]) revert ClaimReplay();
        bytes32 digest = keccak256(
            abi.encode(
                "Heirloom:check-in",
                block.chainid,
                address(this),
                epoch,
                nonce
            )
        );
        _verifyOwner(ownerPublicKey, ownerSignature, digest);
        consumedOwnerNonces[nonce] = true;

        lastCheckIn = uint64(block.timestamp);
        epoch++;

        if (activeClaim.active) {
            emit ClaimCancelled(activeClaim.claimId);
            delete activeClaim;
        }
        emit CheckedIn(msg.sender, epoch);
    }

    function replaceHeir(
        bytes32 newHeirKeyHash,
        bytes calldata ownerPublicKey,
        bytes calldata ownerSignature,
        uint64 nonce
    ) external {
        if (activeClaim.active) revert ClaimAlreadyActive();
        if (newHeirKeyHash == bytes32(0)) revert InvalidAmount();
        if (consumedOwnerNonces[nonce]) revert ClaimReplay();

        bytes32 digest = keccak256(
            abi.encode(
                "Heirloom:replace-heir",
                block.chainid,
                address(this),
                epoch,
                nonce,
                newHeirKeyHash
            )
        );
        _verifyOwner(ownerPublicKey, ownerSignature, digest);
        consumedOwnerNonces[nonce] = true;

        bytes32 previousHash = heirKeyHash;
        heirKeyHash = newHeirKeyHash;
        emit HeirChanged(previousHash, newHeirKeyHash);
    }

    function withdraw(
        address payable to,
        uint256 amount,
        bytes calldata ownerPublicKey,
        bytes calldata ownerSignature,
        uint64 nonce
    ) external {
        if (to == address(0) || amount == 0 || amount > address(this).balance) revert InvalidAmount();
        if (activeClaim.active) revert ClaimAlreadyActive();
        if (pendingWithdrawal.active) revert WithdrawalAlreadyPending();
        if (consumedOwnerNonces[nonce]) revert ClaimReplay();

        bytes32 digest = keccak256(
            abi.encode(
                "Heirloom:withdraw",
                block.chainid,
                address(this),
                epoch,
                nonce,
                to,
                amount
            )
        );
        _verifyOwner(ownerPublicKey, ownerSignature, digest);
        consumedOwnerNonces[nonce] = true;

        uint64 scheduledAt = uint64(block.timestamp);
        pendingWithdrawal = Withdrawal({
            active: true,
            scheduledAt: scheduledAt,
            nonce: nonce,
            to: to,
            amount: amount
        });
        emit WithdrawalScheduled(nonce, to, amount, scheduledAt + challengePeriod);
    }

    function cancelWithdrawal(
        bytes calldata ownerPublicKey,
        bytes calldata ownerSignature,
        uint64 nonce
    ) external {
        Withdrawal memory withdrawal = pendingWithdrawal;
        if (!withdrawal.active) revert WithdrawalNotPending();
        if (consumedOwnerNonces[nonce]) revert ClaimReplay();

        bytes32 digest = keccak256(
            abi.encode(
                "Heirloom:cancel-withdrawal",
                block.chainid,
                address(this),
                epoch,
                nonce,
                withdrawal.nonce
            )
        );
        _verifyOwner(ownerPublicKey, ownerSignature, digest);
        consumedOwnerNonces[nonce] = true;
        delete pendingWithdrawal;
        emit WithdrawalCancelled(withdrawal.nonce);
    }

    function executeWithdrawal() external {
        Withdrawal memory withdrawal = pendingWithdrawal;
        if (!withdrawal.active) revert WithdrawalNotPending();
        if (activeClaim.active) revert ClaimAlreadyActive();
        if (uint64(block.timestamp) < withdrawal.scheduledAt + challengePeriod) {
            revert WithdrawalDelayActive();
        }

        delete pendingWithdrawal;
        (bool success,) = withdrawal.to.call{value: withdrawal.amount}("");
        if (!success) revert TransferFailed();
        emit Withdrawn(withdrawal.nonce, withdrawal.to, withdrawal.amount);
    }

    function startClaim(
        uint64 claimId,
        address payout,
        bytes calldata heirPublicKey,
        bytes calldata heirSignature
    ) external {
        if (consumedClaimIds[claimId]) revert ClaimReplay();
        if (payout == address(0)) revert InvalidAmount();
        if (uint64(block.timestamp) < lastCheckIn + inactivityPeriod) revert VaultInactive();

        bytes32 heirHash = keccak256(heirPublicKey);
        if (heirHash != heirKeyHash) revert InvalidHeirSignature();

        bytes32 digest = keccak256(
            abi.encode(
                "Heirloom:claim",
                block.chainid,
                address(this),
                claimId,
                payout,
                epoch
            )
        );
        _verifyHeir(heirPublicKey, heirSignature, digest);
        consumedClaimIds[claimId] = true;

        if (pendingWithdrawal.active) {
            emit WithdrawalCancelled(pendingWithdrawal.nonce);
            delete pendingWithdrawal;
        }
        // A newly signed claim replaces the active one, so an unpayable
        // payout address cannot lock the vault. The challenge window restarts.
        if (activeClaim.active) {
            emit ClaimCancelled(activeClaim.claimId);
        }
        activeClaim = Claim({
            active: true,
            startedAt: uint64(block.timestamp),
            claimId: claimId,
            payout: payout,
            epoch: epoch
        });
        emit ClaimStarted(claimId, payout, epoch);
    }

    function claim(uint64 claimId) external {
        Claim memory claimData = activeClaim;
        if (!claimData.active) revert ClaimNotActive();
        if (claimData.claimId != claimId) revert ClaimReplay();
        if (claimData.epoch != epoch) revert ClaimReplay();
        if (uint64(block.timestamp) < claimData.startedAt + challengePeriod) {
            revert ChallengeWindowActive();
        }
        uint256 amount = address(this).balance;
        delete activeClaim;

        (bool success,) = claimData.payout.call{value: amount}("");
        if (!success) revert TransferFailed();
        emit Claimed(claimId, claimData.payout, amount);
    }

    function _verifyOwner(
        bytes calldata publicKey,
        bytes calldata signature,
        bytes32 digest
    ) private view {
        if (keccak256(publicKey) != ownerKeyHash) revert InvalidOwnerSignature();
        if (publicKey.length != 1952 || signature.length != 3309) {
            revert InvalidOwnerSignature();
        }

        bytes memory input = bytes.concat(publicKey, signature, abi.encodePacked(digest));
        (bool success, bytes memory output) = ML_DSA_PRECOMPILE.staticcall(input);
        if (!success || !_validVerifierOutput(output)) revert InvalidOwnerSignature();
    }

    function _verifyHeir(
        bytes calldata publicKey,
        bytes calldata signature,
        bytes32 digest
    ) private view {
        if (publicKey.length != 32 || signature.length != 7856) {
            revert InvalidHeirSignature();
        }

        bytes memory input = bytes.concat(publicKey, abi.encodePacked(digest), signature);
        (bool success, bytes memory output) = SLH_DSA_PRECOMPILE.staticcall(input);
        if (!success || !_validVerifierOutput(output)) revert InvalidHeirSignature();
    }

    function _validVerifierOutput(bytes memory output) private pure returns (bool) {
        return output.length == 32 && uint256(bytes32(output)) == 1;
    }
}