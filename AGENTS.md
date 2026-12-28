# Development process

For each requested change:

1. Implement the change and test it in the local environment. Run relevant
   targeted checks and, before deployment, `npm test` and `npm run build`.
2. Commit the change and push it to `main`, following repository branch rules.
3. Deploy to GitHub Pages using the **Deploy artifacts** workflow. A push to
   `main` triggers the workflow; if that run requires action, the workflow can
   also be started manually from the Actions tab.
4. Verify that the deployment workflow succeeds and report any failure or
   inability to verify the live site.

Do not report a change as deployed until the deployment succeeds. If testing,
committing, pushing, or deploying is blocked, report the blocker explicitly.
