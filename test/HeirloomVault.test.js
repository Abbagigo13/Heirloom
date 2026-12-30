const { expect } = require("chai");
const { ethers } = require("hardhat");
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
    ).to.be.revertedWithCustomError(fixture.vault, "ClaimAlreadyActive");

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
});
