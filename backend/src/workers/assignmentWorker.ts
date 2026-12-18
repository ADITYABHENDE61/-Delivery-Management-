import { retryAcceptedOrders } from '../services/assignment.js';

let timer: NodeJS.Timeout | undefined;
export function startAssignmentWorker() {
  if (timer) return;
  const tick = () => { void retryAcceptedOrders().catch((error) => console.error('Assignment retry failed:', error)); };
  tick();
  timer = setInterval(tick, 3000);
}
