import * as esbuild from "esbuild";
const min = process.argv.includes("--min");
const common = { bundle: true, format: "esm", target: "chrome130", logLevel: "warning", minify: min, sourcemap: false, legalComments: "none" };
await esbuild.build({ ...common, entryPoints: ["src/main.js"], outfile: "app/dist/app.js" });
await esbuild.build({ ...common, entryPoints: ["src/workers/texture-worker.js"], outfile: "app/dist/texture-worker.js" });
console.log("build ok" + (min ? " (min)" : ""));
