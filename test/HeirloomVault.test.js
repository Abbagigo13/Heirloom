const { expect } = require("chai");
const { ethers, network } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

describe("HeirloomVault", function () {
  async function deployFixture({ mlValid = true, slhValid = true } = {}) {
    const [owner, heir, stranger] = await ethers.getSigners();
    const Mock = await ethers.getContractFactory("MockPrecompile");
    const ml = await Mock.deploy(mlValid);
    const slh = await Mock.deploy(slhValid);

    const ownerKey = ethers.zeroPadBytes("0x11", 1952);
    const ownerKeyHash = ethers.keccak256(ownerKey);
    const heirKey = ethers.zeroPadBytes("0x22", 32);
    const heirKeyHash = ethers.keccak256(heirKey);
    const heirSignature = ethers.zeroPadBytes("0x33", 7856);
    const ownerSignature = ethers.zeroPadBytes("0x44", 3309);

    const Vault = await ethers.getContractFactory("HeirloomVault");
    const vault = await Vault.deploy(
      ownerKeyHash,
      heirKeyHash,
      90 * 24 * 60 * 60,
      30 * 24 * 60 * 60,
      await ml.getAddress(),
      await slh.getAddress()
    );

    return {
      vault,
      ml,
      slh,
      owner,
      heir,
      stranger,
      ownerKey,
      ownerKeyHash,
      heirKey,
      heirKeyHash,
      heirSignature,
      ownerSignature
    };
  }

  it("accepts deposits", async function () {
    const { vault, owner } = await deployFixture();
    await expect(vault.connect(owner).deposit({ value: ethers.parseEther("1") }))
      .to.emit(vault, "Deposited")
      .withArgs(owner.address, ethers.parseEther("1"));
    expect(await ethers.provider.getBalance(await vault.getAddress())).to.equal(
      ethers.parseEther("1")
    );
  });

  it("checks in with an owner signature and cancels a claim", async function () {
    const fixture = await deployFixture();
    const { vault, owner, ownerKey, ownerSignature } = fixture;

    await vault.deposit({ value: ethers.parseEther("1") });
    await time.increase(91 * 24 * 60 * 60);
    await vault.startClaim(
      1,
      owner.address,
      fixture.heirKey,
      fixture.heirSignature
    );

    await expect(
      vault.checkIn(ownerKey, ownerSignature, 1)
    ).to.emit(vault, "ClaimCancelled").withArgs(1);

    await expect(
      vault.checkIn(ownerKey, ownerSignature, 1)
    ).to.be.revertedWithCustomError(vault, "ClaimReplay");
  });

  it("rejects an invalid heir signature", async function () {
    const fixture = await deployFixture({ slhValid: false });
    await fixture.vault.deposit({ value: ethers.parseEther("1") });
    await time.increase(91 * 24 * 60 * 60);

    await expect(
      fixture.vault.startClaim(
        1,
        fixture.owner.address,
        fixture.heirKey,
        fixture.heirSignature
      )
    ).to.be.revertedWithCustomError(fixture.vault, "InvalidHeirSignature");
  });

  it("starts a claim and releases funds after the challenge period", async function () {
    const fixture = await deployFixture();
    await fixture.vault.deposit({ value: ethers.parseEther("1") });
    await time.increase(91 * 24 * 60 * 60);

    await expect(
      fixture.vault.startClaim(
        7,
        fixture.heir.address,
        fixture.heirKey,
        fixture.heirSignature
      )
    ).to.emit(fixture.vault, "ClaimStarted").withArgs(7, fixture.heir.address, 1);

    await time.increase(31 * 24 * 60 * 60);
    await expect(
      fixture.vault.claim(7)
    ).to.emit(fixture.vault, "Claimed");

    expect(await ethers.provider.getBalance(fixture.heir.address)).to.be.above(
      ethers.parseEther("10000")
    );
  });

  it("delays owner withdrawals and pays only the signed amount and recipient", async function () {
    const fixture = await deployFixture();
    const { vault, owner, heir, ownerKey, ownerSignature } = fixture;
    const amount = ethers.parseEther("0.4");
    const heirBalanceBefore = await ethers.provider.getBalance(heir.address);

    await vault.deposit({ value: ethers.parseEther("1") });
    await expect(
      vault.withdraw(heir.address, amount, ownerKey, ownerSignature, 12)
    ).to.emit(vault, "WithdrawalScheduled");

    const pending = await vault.pendingWithdrawal();
    expect(pending.active).to.equal(true);
    expect(pending.to).to.equal(heir.address);
    expect(pending.amount).to.equal(amount);
    expect(await ethers.provider.getBalance(await vault.getAddress())).to.equal(
      ethers.parseEther("1")
    );

    await expect(
      vault.connect(owner).executeWithdrawal()
    ).to.be.revertedWithCustomError(vault, "WithdrawalDelayActive");

    await time.increase(30 * 24 * 60 * 60);
    await expect(vault.connect(owner).executeWithdrawal())
      .to.emit(vault, "Withdrawn")
      .withArgs(12, heir.address, amount);
    expect(await ethers.provider.getBalance(heir.address)).to.equal(
      heirBalanceBefore + amount
    );
    expect((await vault.pendingWithdrawal()).active).to.equal(false);
    expect(await ethers.provider.getBalance(await vault.getAddress())).to.equal(
      ethers.parseEther("0.6")
    );
  });

  it("allows an owner-signed cancellation during the withdrawal delay", async function () {
    const fixture = await deployFixture();
    const { vault, ownerKey, ownerSignature, heir } = fixture;

    await vault.deposit({ value: ethers.parseEther("1") });
    await vault.withdraw(
      heir.address,
      ethers.parseEther("1"),
      ownerKey,
      ownerSignature,
      20
    );
    await expect(
      vault.cancelWithdrawal(ownerKey, ownerSignature, 21)
    ).to.emit(vault, "WithdrawalCancelled").withArgs(20);

    expect((await vault.pendingWithdrawal()).active).to.equal(false);
    await time.increase(31 * 24 * 60 * 60);
    await expect(
      vault.executeWithdrawal()
    ).to.be.revertedWithCustomError(vault, "WithdrawalNotPending");
  });

  it("lets a valid heir claim supersede a pending owner withdrawal after inactivity", async function () {
    const fixture = await deployFixture();
    const { vault, ownerKey, ownerSignature, heir } = fixture;

    await vault.deposit({ value: ethers.parseEther("1") });
    await time.increase(91 * 24 * 60 * 60);
    await vault.withdraw(
      heir.address,
      ethers.parseEther("1"),
      ownerKey,
      ownerSignature,
      30
    );

    await expect(
      vault.startClaim(31, heir.address, fixture.heirKey, fixture.heirSignature)
    ).to.emit(vault, "WithdrawalCancelled").withArgs(30);
    expect((await vault.pendingWithdrawal()).active).to.equal(false);

    await time.increase(31 * 24 * 60 * 60);
    await expect(vault.claim(31)).to.emit(vault, "Claimed");
    expect(await ethers.provider.getBalance(await vault.getAddress())).to.equal(0);
  });

  it("lets the heir replace a claim whose payout address rejects payment", async function () {
    const fixture = await deployFixture();
    const { vault, heir, stranger, heirKey, heirSignature } = fixture;
    const amount = ethers.parseEther("1");

    // Turn an address into a contract that always reverts.
    await network.provider.send("hardhat_setCode", [stranger.address, "0x60006000fd"]);
    await vault.deposit({ value: amount });
    await time.increase(91 * 24 * 60 * 60);
    await vault.startClaim(1, stranger.address, heirKey, heirSignature);
    await time.increase(31 * 24 * 60 * 60);
    await expect(vault.claim(1)).to.be.revertedWithCustomError(vault, "TransferFailed");

    await expect(vault.startClaim(2, heir.address, heirKey, heirSignature))
      .to.emit(vault, "ClaimCancelled").withArgs(1);
    await expect(vault.claim(2))
      .to.be.revertedWithCustomError(vault, "ChallengeWindowActive");

    await time.increase(31 * 24 * 60 * 60);
    await expect(vault.claim(2)).to.changeEtherBalance(heir, amount);
  });

  it("rejects a consumed claim ID", async function () {
    const fixture = await deployFixture();
    await fixture.vault.deposit({ value: ethers.parseEther("1") });
    await time.increase(91 * 24 * 60 * 60);

    await fixture.vault.startClaim(
      7,
      fixture.heir.address,
      fixture.heirKey,
      fixture.heirSignature
    );

    await expect(
      fixture.vault.startClaim(
        7,
        fixture.heir.address,
        fixture.heirKey,
        fixture.heirSignature
      )
    ).to.be.revertedWithCustomError(fixture.vault, "ClaimReplay");

    await time.increase(31 * 24 * 60 * 60);
    await fixture.vault.claim(7);

    await fixture.vault.deposit({ value: ethers.parseEther("1") });
    await time.increase(91 * 24 * 60 * 60);
    await expect(
      fixture.vault.startClaim(
        7,
        fixture.heir.address,
        fixture.heirKey,
        fixture.heirSignature
      )
    ).to.be.revertedWithCustomError(fixture.vault, "ClaimReplay");
  });

  describe("negative paths", function () {
    it("rejects a check-in signed by a key that is not the owner key", async function () {
      const { vault, ownerSignature } = await deployFixture();
      const wrongKey = ethers.zeroPadBytes("0x99", 1952);
      await expect(
        vault.checkIn(wrongKey, ownerSignature, 1)
      ).to.be.revertedWithCustomError(vault, "InvalidOwnerSignature");
    });

    it("rejects a malformed owner key or signature length", async function () {
      const { vault, ownerKey, ownerSignature } = await deployFixture();
      await expect(
        vault.checkIn(ethers.dataSlice(ownerKey, 0, 1951), ownerSignature, 1)
      ).to.be.revertedWithCustomError(vault, "InvalidOwnerSignature");
      await expect(
        vault.checkIn(ownerKey, ethers.dataSlice(ownerSignature, 0, 3308), 1)
      ).to.be.revertedWithCustomError(vault, "InvalidOwnerSignature");
    });

    it("rejects a check-in when the ML-DSA precompile returns false", async function () {
      const fixture = await deployFixture({ mlValid: false });
      await expect(
        fixture.vault.checkIn(fixture.ownerKey, fixture.ownerSignature, 1)
      ).to.be.revertedWithCustomError(fixture.vault, "InvalidOwnerSignature");
    });

    it("rejects an heir claim before the owner is inactive", async function () {
      const fixture = await deployFixture();
      await fixture.vault.deposit({ value: ethers.parseEther("1") });
      await expect(
        fixture.vault.startClaim(1, fixture.heir.address, fixture.heirKey, fixture.heirSignature)
      ).to.be.revertedWithCustomError(fixture.vault, "VaultInactive");
    });

    it("rejects an heir key that does not match heirKeyHash", async function () {
      const fixture = await deployFixture();
      await fixture.vault.deposit({ value: ethers.parseEther("1") });
      await time.increase(91 * 24 * 60 * 60);
      const wrongHeirKey = ethers.zeroPadBytes("0x55", 32);
      await expect(
        fixture.vault.startClaim(1, fixture.heir.address, wrongHeirKey, fixture.heirSignature)
      ).to.be.revertedWithCustomError(fixture.vault, "InvalidHeirSignature");
    });

    it("rejects a claim during the challenge window and with the wrong claim ID", async function () {
      const fixture = await deployFixture();
      await fixture.vault.deposit({ value: ethers.parseEther("1") });
      await time.increase(91 * 24 * 60 * 60);
      await fixture.vault.startClaim(7, fixture.heir.address, fixture.heirKey, fixture.heirSignature);

      await expect(
        fixture.vault.claim(7)
      ).to.be.revertedWithCustomError(fixture.vault, "ChallengeWindowActive");
      await expect(
        fixture.vault.claim(8)
      ).to.be.revertedWithCustomError(fixture.vault, "ClaimReplay");
    });

    it("rejects an owner withdrawal larger than the vault balance", async function () {
      const { vault, heir, ownerKey, ownerSignature } = await deployFixture();
      await vault.deposit({ value: ethers.parseEther("1") });
      await expect(
        vault.withdraw(heir.address, ethers.parseEther("2"), ownerKey, ownerSignature, 40)
      ).to.be.revertedWithCustomError(vault, "InvalidAmount");
    });

    it("freezes heir changes while a claim is active", async function () {
      const fixture = await deployFixture();
      await fixture.vault.deposit({ value: ethers.parseEther("1") });
      await time.increase(91 * 24 * 60 * 60);
      await fixture.vault.startClaim(1, fixture.heir.address, fixture.heirKey, fixture.heirSignature);
      const newHash = ethers.keccak256(ethers.zeroPadBytes("0x77", 32));
      await expect(
        fixture.vault.replaceHeir(newHash, fixture.ownerKey, fixture.ownerSignature, 50)
      ).to.be.revertedWithCustomError(fixture.vault, "ClaimAlreadyActive");
    });

    it("rejects zero-value deposits and zero-address payouts", async function () {
      const fixture = await deployFixture();
      await expect(
        fixture.vault.deposit({ value: 0 })
      ).to.be.revertedWithCustomError(fixture.vault, "InvalidAmount");
      await time.increase(91 * 24 * 60 * 60);
      await expect(
        fixture.vault.startClaim(1, ethers.ZeroAddress, fixture.heirKey, fixture.heirSignature)
      ).to.be.revertedWithCustomError(fixture.vault, "InvalidAmount");
    });
  });
});
