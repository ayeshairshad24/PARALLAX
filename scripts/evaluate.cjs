const data = require("../evidence/lighting.json");
console.log(
  JSON.stringify(
    {
      selection: data.selection,
      final: data.final,
      poorSession: data.poorSession,
      examples: data.examples,
    },
    null,
    2,
  ),
);
