# Claude connector

Super admins can manage the site's content by chatting with Claude on the web, desktop or phone. Claude reaches the site through `/api/mcp`, a remote MCP server inside this app.

## Turn it on

1. Check that `NEXT_PUBLIC_APP_URL` is the final address of the site, with no redirect (for example from `www`). Claude needs an exact match.
2. Release the code with its migration, `20261221000000_mcp_connections`.
3. Set `CLAUDE_CONNECTOR_ENABLED=true` in the server settings and redeploy. Without it every connector address answers 404.
4. Turn on two-factor sign-in for your super admin account.
5. Open Admin → Claude and follow the steps there.

To stop everything at once, remove `CLAUDE_CONNECTOR_ENABLED` and redeploy. To stop one connection, use Disconnect in Admin → Claude.

## What Claude can do

| Area | Read | Change | Delete |
| --- | --- | --- | --- |
| Posts: jobs, private jobs, results, admit cards, answer keys, admissions, syllabus, blog | Yes | Yes | Yes, 15 at a time |
| Categories, departments, states, districts, slider, notifications | Yes | Yes | Yes |
| Content bot, job feeds, cleanup, SEO and its autopilot | Yes | Yes | Yes |
| Ads | Yes | Switch and move existing ads | No |
| Dashboard, review queue, analytics | Totals | No | No |

New posts wait for review unless the person asks Claude to publish. Publishing and notifications reach subscribers at once.

Claude has no way to reach users, profiles, resumes, applications, comments, reports, payouts, coins, contact messages, newsletter emails, logs, API keys, exports or uploads.

These stay in the admin panel even for content, because a mistake could hand the site to someone else: new ad code, canonical addresses on other sites, redirects to other sites, who receives SEO reports, and extra hosts for the content bot.

## How it is protected

- **Sign-in:** OAuth 2.1 with PKCE. Codes go only to `https://claude.ai/api/mcp/auth_callback` or to Claude Code on the same computer. A code works once, for five minutes.
- **Approval:** needs a super admin, two-factor sign-in, and a fresh authenticator code, so a stolen browser session is not enough.
- **Tokens:** stored only as hashes. Access lasts an hour. Refresh tokens change on every use, and an old one that turns up later ends the connection. A connection ends after 30 days without use, and after 90 days in any case.
- **Every request:** role, two-factor and password change are read from the database again. If the database cannot answer, access is refused.
- **Operations:** only those listed in `src/lib/mcp/catalog` exist. Each lists the fields Claude may see, so a new database field stays hidden until someone adds it there.
- **Limits per hour and person:** 600 reads, 120 changes, 15 deletes.
- **Log:** every change is written to the activity log as `CLAUDE_CHANGE` or `CLAUDE_DELETE` before it runs. If that fails, the change does not run.
- "Sign out other devices" also ends Claude connections.

Text from other websites can try to give Claude instructions. Results are marked as untrusted data, but the real protection is the person: keep Claude's approval question on for changing and deleting.

## Add an operation

Add it to a file in `src/lib/mcp/catalog`, with its kind, input and allowed output fields. `tests/unit/lib/mcp/catalog.test.ts` checks every operation for personal fields. Anything that removes data must be of kind `delete`.

## Test it

```bash
npx vitest run tests/unit/lib/mcp tests/integration/api/mcp
MCP_TEST_DATABASE_URL=postgresql://…/govjobs_e2e node tests/e2e/claude-connector.mjs
```

The second command needs a running copy of the site on `http://localhost:3100` with the connector on, using a throwaway database whose name ends in `_e2e`.
