import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// Deploys the Sotto contract. One deployment serves many suppliers.
export default buildModule("Sotto", (m) => {
  const sotto = m.contract("Sotto");
  return { sotto };
});
