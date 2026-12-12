import { getDb } from "../app/lib/db.server.js";
import { migrate } from "../app/lib/migrate.server.js";

const db = await getDb();
await migrate(db);
await db.close();
