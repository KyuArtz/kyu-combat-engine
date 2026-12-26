const { runStressTest } = require("./stressTest.js");

async function main() {
  const battles = process.argv[2] === undefined ? 1000 : Number(process.argv[2]);
  const startSeed = process.argv[3] === undefined ? 1 : Number(process.argv[3]);
  const report = await runStressTest({ battles, startSeed, includeBattleSummaries: false });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (report.summary.failed > 0 || report.summary.determinismFailures > 0) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.stack || error.message}\n`);
    process.exitCode = 1;
  });
}

module.exports = { main };
