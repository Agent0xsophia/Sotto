import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// Deploys the Sotto contract and the testnet confidential token. One deployment serves many suppliers.
export default buildModule("SottoV2", (m) => {
  const sotto = m.contract("Sotto");
  const usd = m.contractAt("ConfidentialUSDMock", m.readEventArgument(sotto, "AssetCreated", "asset"));
  return { sotto, usd };
});
