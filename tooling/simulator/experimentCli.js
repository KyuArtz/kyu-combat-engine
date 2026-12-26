"use strict";
const fs=require("node:fs");
const path=require("node:path");
const {createExperiment,validateExperiment,toCSV,compareExperiments}=require("./experimentIO.js");
function readJSON(file){return JSON.parse(fs.readFileSync(file,"utf8"));}
function usage(){console.log("Experiment tools:\n  node simulator/experimentCli.js export <report.json> <json|csv> <output> [label]\n  node simulator/experimentCli.js validate <experiment.json>\n  node simulator/experimentCli.js compare <baseline.experiment.json> <candidate.experiment.json> [output.json]");}
function main(argv=process.argv.slice(2)){
  const [command,...args]=argv;
  if(command==="export"){
    const [input,format,output,label=""]=args;if(!input||!format||!output||! ["json","csv"].includes(format)){usage();return 2;}
    const experiment=createExperiment(readJSON(input),{label});const validation=validateExperiment(experiment);if(!validation.valid)throw new Error(validation.issues.join("; "));
    fs.writeFileSync(output,format==="csv"?toCSV(experiment):JSON.stringify(experiment,null,2));console.log(`Exported ${experiment.kind} experiment (${format}) → ${path.resolve(output)}`);return 0;
  }
  if(command==="validate"){
    const [input]=args;if(!input){usage();return 2;}const result=validateExperiment(readJSON(input));console.log(JSON.stringify(result,null,2));return result.valid?0:1;
  }
  if(command==="compare"){
    const [baselineFile,candidateFile,output]=args;if(!baselineFile||!candidateFile){usage();return 2;}const result=compareExperiments(readJSON(baselineFile),readJSON(candidateFile));const json=JSON.stringify(result,null,2);if(output){fs.writeFileSync(output,json);console.log(`Comparison saved → ${path.resolve(output)}`);}else console.log(json);return 0;
  }
  usage();return 2;
}
if(require.main===module){try{process.exitCode=main();}catch(error){console.error(`Experiment CLI error: ${error.message}`);process.exitCode=1;}}
module.exports={main};
