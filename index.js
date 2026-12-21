const core = require('@actions/core');
const exec = require('@actions/exec');
const _ = require('lodash');

async function run() {

    try {
        let workspace = process.env.GITHUB_WORKSPACE;
        let currentRunnerID = process.env.GITHUB_RUN_ID;
        let repoUrl = "https://github.com/" +  process.env.GITHUB_REPOSITORY + ".git";
        let ref = process.env.GITHUB_REF;
        let token = core.getInput('token');
        let mode = core.getInput('mode');
        let url_id = core.getInput('url_id');
        let api_url = core.getInput('api_url');
        let api_url_param= "";
        let reporter="";
        let service = core.getInput('cloud');
        const cloud = core.getInput('cloud') == null ? "0" : core.getInput('cloud');
        const useServiceNow = String(cloud).trim() === "1" || String(cloud).trim().toLowerCase() === "servicenow";
        const docker_name = useServiceNow
        ? "qualityclouds/pipeline-servicenow"
        : "qualityclouds/pipeline-salesforce";
        
        if(api_url != null && api_url != "") api_url_param = `-e API_URL=${api_url}`;
       
        let branch = ref.replace("refs/heads/", "")

        // getInput returns "" (not null) when the input is not set. ServiceNow keeps cloud as its default:
        // its image ignored MODE until QBRT-4268, so ServiceNow workflows without mode ran a cloud scan.
        if(!mode) mode = useServiceNow ? "cloud" : "local";

        let version = core.getInput('version');
        if(!version) {
            version = "latest";
        }

        let operation = "PUSH";
        let headRef = process.env.GITHUB_HEAD_REF;
        let baseRef = process.env.GITHUB_BASE_REF;
        if(headRef != null && headRef != ""){
            console.log('base :' + baseRef + ' head :' + headRef);
            operation = "PR";
            branch = headRef.replace("refs/heads/", "")
        }

        const fs = require('fs');
        const eventPath = process.env.GITHUB_EVENT_PATH;

        const eventData = JSON.parse(fs.readFileSync(eventPath, 'utf8'));

        const pullNumber = eventData.pull_request?.number;

        const review = core.getInput('review');
        const allIssues = core.getInput('allIssues');
        const gitHubToken = core.getInput('gitHubToken');
        const pr_fails_on_blockers = core.getInput('pr_fails_on_blockers') == null ? "false" : core.getInput('pr_fails_on_blockers');
        const zip_path = core.getInput('zip_path');
        const codequality = core.getInput('codequality') == null ? "false" : core.getInput('codequality');

        if(mode === "local" && !zip_path) {
            core.setFailed('zip_path is required when mode is local: set it to the zip file to scan, or set mode: cloud');
            return;
        }

        console.log('starting the scan');
        console.log('github run id :' + currentRunnerID);
        console.log('mode :' + mode);
        console.log('url_id :' + url_id);
        console.log('branch :' + branch);
     
        await exec.exec(`docker pull ${docker_name} -q`);
 
        const scan_command = useServiceNow ? "snow-scan" : "sf-scan";
        
        let command = (`docker run --user root -v ${workspace}:/src/:rw --network="host" ${api_url_param} -e REPO_URL=${repoUrl} -e QC_API_KEY=${token} -e diff_mode="1" -e MODE=${mode} -e URL_ID=${url_id} -e BRANCH=${branch} -e OPERATION=${operation} -e PR_NUMBER=${pullNumber} -e REPORTER_TOKEN=${gitHubToken} -e REVIEW=${review} -e ALL_ISSUES=${allIssues} -e PR_FAILS_ON_BLOCKERS=${pr_fails_on_blockers} -e ZIP_PATH=${zip_path} -e CODEQUALITY=${codequality} -t ${docker_name}:${version} ${scan_command}`);

        try {
            await exec.exec(command);
        } catch (err) {
            core.setFailed('failed to scan the target: ' + err.toString());
        }
    } catch (error) {
        core.setFailed(error.message);
    }
}

run();
