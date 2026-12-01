import { BookPulseStore } from './db.js';
import { BookPulseService } from './service.js';
import { createApiServer } from './app.js';

const PORT = Number(process.env.PORT ?? '4000');
const SQLITE_PATH = process.env.SQLITE_PATH ?? './data/bookpulse.sqlite';

const store = new BookPulseStore(SQLITE_PATH);
const service = new BookPulseService(store);
const server = createApiServer(service);

server.listen(PORT, '127.0.0.1', () => {
  console.log(`BookPulse API listening on http://127.0.0.1:${PORT}`);
});
