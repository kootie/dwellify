import { ethers } from "hardhat";

async function main() {
  console.log("Deploying KoParent Token...");

  const KoParentToken = await ethers.getContractFactory("KoParentToken");
  const token = await KoParentToken.deploy();

  await token.deployed();

  console.log("KoParent Token deployed to:", token.address);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  }); 