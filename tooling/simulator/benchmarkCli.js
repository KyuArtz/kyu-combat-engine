'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { loadProfile } = require('../../application/profiles/index.js');
const { runBenchmarkSuite, compareBenchmarkSuites } = require('./benchmarkSuite.js');

async function main(args = process.argv.slice(2)) {
  const [command, ...rest] = args;
  if (command === 'run') {
    const [profileId = 'fod', battlesText = '100', seedText = '50000', output = 'benchmark-baseline.json'] = rest;
    const battles = Number(battlesText), startSeed = Number(seedText);
    const report = await runBenchmarkSuite(loadProfile(profileId), { battles, startSeed });
    const outputPath = path.resolve(process.cwd(), output);
    fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`);
    process.stdout.write(`Benchmark completed: ${report.scenarios.length} scenario(s), ${battles} battles each.\nSaved: ${outputPath}\n`);
    const failing = report.scenarios.filter((record) => record.metrics.failures > 0);
    if (failing.length > 0) {
      for (const record of failing) {
        const sample = record.failures?.[0]?.message ? ` First error: ${record.failures[0].message}` : '';
        process.stderr.write(`WARNING: scenario "${record.scenario.id}" had ${record.metrics.failures} failed and ${record.metrics.completed} completed battle(s).${sample}\n`);
      }
      process.exitCode = 1;
    }
    return report;
  }
  if (command === 'compare') {
    if (rest.length !== 2) throw new Error('Usage: npm run benchmark -- compare <baseline.json> <candidate.json>');
    const [baselinePath, candidatePath] = rest.map((file) => path.resolve(process.cwd(), file));
    const result = compareBenchmarkSuites(JSON.parse(fs.readFileSync(baselinePath, 'utf8')), JSON.parse(fs.readFileSync(candidatePath, 'utf8')));
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return result;
  }
  throw new Error('Usage: npm run benchmark -- run [profileId] [battles] [startSeed] [output.json] | compare <baseline.json> <candidate.json>');
}
if (require.main === module) main().catch((error) => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
module.exports = { main };
