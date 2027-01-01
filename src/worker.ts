import { parentPort, workerData } from "node:worker_threads";
import {
  Planner,
  propose,
  greedy,
  preview,
  outcomes,
  openingPosition,
  identity,
  staticPlacements,
  validateScore,
  score,
  model,
} from "./stage";
const { operation, state, sc = score, m = model, certificate } = workerData;
try {
  let result: any;
  if (operation === "proposal") result = propose(sc, m);
  else if (operation === "validate") {
    const errors = validateScore(sc);
    if (errors.length) result = { errors };
    else {
      const a = openingPosition(sc),
        p = new Planner(sc, m);
      result = {
        errors,
        placements: staticPlacements(sc),
        uninterrupted: new Planner(sc, m, false).result(a),
        guaranteed: p.result(a, certificate),
      };
    }
  } else {
    const planner = new Planner(sc, m);
    result = {
      ...planner.result(state, certificate),
      greedy: greedy(state, sc, m),
      version: state.version,
    };
  }
  parentPort?.postMessage({ result });
} catch (e) {
  parentPort?.postMessage({ error: (e as Error).message });
}
