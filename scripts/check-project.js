const fs = require("fs");
const path = require("path");

const required = [
  "package.json",
  "src/main/main.js",
  "src/main/preload.js",
  "src/renderer/pet.html",
  "src/renderer/settings.html",
  "src/renderer/pet.js",
  "src/renderer/settings.js",
  "src/renderer/styles.css",
  "src/renderer/assets/sample-pet.svg"
];

const missing = required.filter((file) => !fs.existsSync(path.join(__dirname, "..", file)));

if (missing.length > 0) {
  console.error(`Missing files:\n${missing.join("\n")}`);
  process.exit(1);
}

console.log("Project files look good.");
