import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// Deploys the Sotto contract and the testnet confidential token. One deployment serves many suppliers.
export default buildModule("Sotto", (m) => {
  const sotto = m.contract("Sotto");
  const usd = m.contract("ConfidentialUSDMock");
  return { sotto, usd };
});
