import { autoCancelPlacedOrders, simulationTick } from '../services/simulation.js';

let simulationTimer: NodeJS.Timeout | undefined;
let cancelTimer: NodeJS.Timeout | undefined;
export function startSimulationWorkers() {
  if (simulationTimer || cancelTimer) return;
  const tick = () => { void simulationTick().catch((error) => console.error('Simulation tick failed:', error)); };
  const cancel = () => { void autoCancelPlacedOrders().catch((error) => console.error('Auto-cancel failed:', error)); };
  tick(); cancel();
  simulationTimer = setInterval(tick, 1000);
  cancelTimer = setInterval(cancel, 5000);
}
