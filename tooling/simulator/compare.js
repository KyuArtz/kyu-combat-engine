'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { compareStressReports } = require('./balanceAnalytics.js');

function main(args = process.argv.slice(2)) {
  if (args.length !== 2) {
    throw new Error('Usage: npm run compare -- <baseline-report.json> <candidate-report.json>');
  }
  const [baselinePath, candidatePath] = args.map((value) => path.resolve(process.cwd(), value));
  const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
  const candidate = JSON.parse(fs.readFileSync(candidatePath, 'utf8'));
  process.stdout.write(`${JSON.stringify(compareStressReports(baseline, candidate), null, 2)}\n`);
}

if (require.main === module) {
  try { main(); } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
module.exports = { main };
