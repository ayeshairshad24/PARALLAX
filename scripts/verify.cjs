const fs = require("node:fs");
const { verify } = require("./oracle.cjs");
try {
  const [score, model, certificate] = process.argv.slice(2);
  if (!certificate)
    throw Error(
      "Usage: node scripts/verify.cjs score.json model.json certificate.json [--optimal]",
    );
  const read = (p) => JSON.parse(fs.readFileSync(p));
  console.log(
    JSON.stringify(
      verify(read(score), read(model), read(certificate), {
        optimal: process.argv.includes("--optimal"),
      }),
      null,
      2,
    ),
  );
} catch (e) {
  console.error("REJECTED:", e.message);
  process.exitCode = 1;
}
