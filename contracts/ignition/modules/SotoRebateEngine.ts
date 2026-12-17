import { buildModule } from '@nomicfoundation/hardhat-ignition/modules';

export default buildModule('SotoRebateEngine', (m) => {
  const engine = m.contract('SotoRebateEngine');
  return { engine };
});
