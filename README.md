![Quality Clouds Build Check](./build_check_sf_sn_ban.png)

# action-full-scan

GitHub Action that scans your Salesforce or ServiceNow pull requests against Quality Clouds' governance, security, and platform-standard rules, with inline results.

## Install

Add a workflow file, for example `.github/workflows/quality-clouds.yml`:

```yaml
name: Quality Clouds
on:
  pull_request:

permissions:
  contents: read
  pull-requests: write

concurrency:
  group: quality-clouds-${{ github.head_ref || github.ref }}

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Quality Clouds Scan
        uses: qualityclouds/action-full-scan@2.4.0
        with:
          mode: cloud
          token: ${{ secrets.QC_TOKEN }}
          review: true
          allIssues: true
          gitHubToken: ${{ secrets.GITHUB_TOKEN }}
          pr_fails_on_blockers: true
```

Run the scan on `pull_request` only. Adding `push` makes a push to a branch with an open pull request start two scans of the same branch at once, and the pull request run, the one that posts the review, can fail. The `concurrency` group queues a new run of the same pull request until the previous one ends, so two scans of one branch never overlap.

The `pull-requests: write` permission is required for `review: true` to post the PR review (`cloud` mode) or the summary comment (`local` mode); without it, nothing is posted and the job log shows a warning. Once a `permissions` block is set, the permissions it does not list are removed, so keep `contents: read` for `actions/checkout`.

## ServiceNow without access to your repository (local mode)

In `local` mode Quality Clouds scans a zip that the workflow builds, so it needs no access to your Git repository. This workflow zips the ServiceNow XML files changed in the pull request:

```yaml
name: Quality Clouds
on:
  pull_request:

permissions:
  contents: read
  pull-requests: write

concurrency:
  group: quality-clouds-${{ github.head_ref || github.ref }}

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - name: Zip the changed ServiceNow files
        run: |
          git diff --name-only --diff-filter=ACMR "origin/${{ github.base_ref }}...HEAD" -- '*.xml' > changed.txt
          if [ -s changed.txt ]; then zip -q changes.zip -@ < changed.txt; else echo "No ServiceNow XML files changed"; fi
      - name: Quality Clouds Scan
        if: hashFiles('changes.zip') != ''
        uses: qualityclouds/action-full-scan@2.4.0
        with:
          cloud: servicenow
          mode: local
          zip_path: changes.zip
          token: ${{ secrets.QC_TOKEN }}
          review: true
          gitHubToken: ${{ secrets.GITHUB_TOKEN }}
          pr_fails_on_blockers: true
```

With `review: true`, a `local` mode scan posts one Quality Clouds comment on the pull request, with the Quality Gate result, the scan ID and the blocking issues (all issues with `allIssues: true`). A new run updates that comment instead of adding another one. A zip has no line to anchor inline comments to, so `local` mode does not post a review. The same applies to Salesforce.

For ServiceNow, `mode` defaults to `cloud`: workflows written before `local` mode existed keep running a scan of the branch.

## Governance Policy Violations (Salesforce)

For customers with the Governance Policies add-on, the scan also reports the policy violations of the change. With `review: true` they are in the pull request review (`cloud` mode) or in the summary comment (`local` mode), in a "Policy Violations" section separate from the issues, with the approval status of each one and whether it blocks the Quality Gate. Without the add-on nothing is shown.

To request an approval from the pull request, add this workflow to the default branch of your repository, for example as `.github/workflows/quality-clouds-policy-approval.yml`:

```yaml
name: Quality Clouds policy approval
on:
  issue_comment:
    types: [created]

permissions:
  pull-requests: write

jobs:
  policy-approval:
    if: >-
      github.event.issue.pull_request &&
      startsWith(github.event.comment.body, '/policy-approval') &&
      contains(fromJSON('["OWNER", "MEMBER", "COLLABORATOR"]'), github.event.comment.author_association)
    runs-on: ubuntu-latest
    env:
      PR_NUMBER: ${{ github.event.issue.number }}
    steps:
      - name: Request the approval
        env:
          QC_API_KEY: ${{ secrets.QC_TOKEN }}
          QC_POLICY_COMMENT: ${{ github.event.comment.body }}
          QC_POLICY_MERGE_REQUEST: ${{ github.event.issue.number }}
        run: |
          set -o pipefail
          docker run --rm -e QC_API_KEY -e QC_POLICY_COMMENT -e QC_POLICY_MERGE_REQUEST -e GITHUB_ACTOR \
            --entrypoint python3 qualityclouds/pipeline-salesforce:latest /opt/request_policy_approval.py | tee result.txt
      - name: Reply with the result
        if: always()
        env:
          GH_TOKEN: ${{ github.token }}
        run: gh pr comment "$PR_NUMBER" --repo "$GITHUB_REPOSITORY" --body-file result.txt
```

Then comment on the pull request with the ids of the section. The section shows the command with the instance filled in, and the justification is mandatory:

```
/policy-approval instance=1432 ids=101,102 desc="Planned change, agreed with the platform team"
```

The workflow replies with the result. The request is made as the owner of `QC_TOKEN`, with the GitHub user and the pull request added to the justification, and a Policy Approver decides it in Quality Clouds.

## Authentication

Requires a Quality Clouds license. Existing customers: generate an API key in the [Admin Portal](https://qualityclouds.com/documentation/qc/admin-portal-overview/administering-api-keys/) and store it as a repository secret. The secret name is up to you: `QC_TOKEN` above is just an example, match it to whatever you name the secret in your repository settings. New to Quality Clouds: [get in touch](https://github.com/qualityclouds/community/discussions) to set up a plan for your team.

## What it does

| Input | Required | What it does |
|---|---|---|
| `token` | Yes | API key used to connect your Quality Clouds ruleset. |
| `mode` | No | `local` scans a given zip file. `cloud` scans the branch the action runs on. Defaults to `local` for Salesforce and `cloud` for ServiceNow. |
| `cloud` | No | Set to `servicenow` for a ServiceNow repo. Defaults to Salesforce. |
| `url_id` | No | Quality Clouds instance id. If empty, the repository URL identifies the instance. |
| `zip_path` | In `local` mode | Path to the zip file to scan. Only used in `local` mode, where the job fails without it and no scan is launched. |
| `review` | No | Set `true` to report the result on the PR: inline comments in `cloud` mode, one summary comment in `local` mode. |
| `allIssues` | No | Set `true` to show blockers and non-blockers. |
| `gitHubToken` | If `review` is `true` | Token used to post the PR review or summary comment, usually `${{ secrets.GITHUB_TOKEN }}`. |
| `pr_fails_on_blockers` | No | Set `true` to fail the check when the scan fails or the Quality Gate doesn't pass, in both modes. When `false`, the result is only reported. Quality Gate thresholds are configured in your Quality Clouds workspace, not in this action. |
| `version` | No | Tag of the Quality Clouds scanner image. Defaults to `latest`. |
| `api_url` | No | Quality Clouds API base URL. Only needed if Quality Clouds support gives you one. |
| `codequality` | No | Has no effect in GitHub: the results are in the job log and, with `review`, in the PR review. |

## Links

- Product: [qualityclouds.ai](https://qualityclouds.ai)
- Documentation: [qualityclouds.com/documentation](https://qualityclouds.com/documentation/)
- Questions and bugs: [community](https://github.com/qualityclouds/community/discussions)

## License

[Apache-2.0](LICENSE)

---

Built by [Quality Clouds](https://qualityclouds.ai), governing enterprise platforms since 2017.
