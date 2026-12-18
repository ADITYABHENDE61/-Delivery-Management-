import 'dotenv/config';
import { createServer } from 'node:http';
import { app } from './app.js';
import { startAssignmentWorker } from './workers/assignmentWorker.js';
import { startSimulationWorkers } from './workers/simulationWorker.js';
import { attachRealtime } from './realtime.js';

const port = Number(process.env.PORT || 4000);
const server = createServer(app);
attachRealtime(server);
server.listen(port, () => console.log(`DispatchOS API listening on ${port}`));
startAssignmentWorker();
startSimulationWorkers();
