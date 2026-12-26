"use strict";
const { listProfiles, loadProfile } = require("../../application/profiles/index.js");
const { validateContentProfile } = require("../../content/contracts/profileValidation.js");
const results = listProfiles().map(({ id }) => validateContentProfile(loadProfile(id)));
let hasErrors = false;
for (const result of results) {
  const errors = result.issues.filter((issue) => issue.severity === "error");
  const warnings = result.issues.filter((issue) => issue.severity === "warning");
  console.log(`${result.valid ? "PASS" : "FAIL"} ${result.profileId}: ${result.characterCount} characters, ${result.skillSetCount ?? "n/a"} skill sets, ${errors.length} errors, ${warnings.length} warnings`);
  for (const issue of result.issues) console.log(`  ${issue.severity.toUpperCase()} ${issue.code} ${issue.path}: ${issue.message}`);
  if (errors.length) hasErrors = true;
}
if (hasErrors) process.exitCode = 1;
else console.log("All registered content profiles passed validation.");
