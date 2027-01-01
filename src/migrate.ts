import "reflect-metadata";
import { init, db } from "./store";
async function main() {
  await init();
  await db.destroy();
  console.log("Database migrations complete");
  process.exit(0);
}
void main();
