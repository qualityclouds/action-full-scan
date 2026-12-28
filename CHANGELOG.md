# Changelog

## 2.4.0

Needs the scanner images with QBRT-4268 (`version: latest`, or a tag released after it).

* ServiceNow local mode: `cloud: servicenow` with `mode: local` and `zip_path` scans a zip of ServiceNow XML files, with no access to your repository.
* For ServiceNow, `mode` defaults to `cloud`, so workflows without `mode` keep running a scan of the branch. Salesforce keeps `local` as its default.
* `mode: local` without `zip_path` fails the job before any scan is launched.
* `review: true` in local mode posts one summary comment on the pull request (Quality Gate result, scan ID, issues), updated on every run. Needs the `pull-requests: write` permission.
* `pr_fails_on_blockers` and `allIssues` apply in both modes. **Behaviour change:** in local mode the job used to fail whenever the Quality Gate was not passed; now it fails only with `pr_fails_on_blockers: true`, as in cloud mode.
