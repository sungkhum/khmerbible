# Khmer Bible for ChatGPT

Nathan Wells • Education & Research • Free for all signed-in Khmer Bible users • All available countries

**Individual publisher.** Lectio operates the study library. The directory subtitle is “Study the Bible in Khmer”. The [listing and cases](khmerbible/plugin.json) and [OAuth configuration](khmerbible/mcp.json) use OpenAI's [plugin submission process](https://developers.openai.com/plugins/deploy/submission). The ZIP includes the existing blue Bible mark for both light and dark themes. Check the listing logo and the smaller prompt icon in both themes before recording. The website and its database run separately. No credentials belong in these files.

## 1. Confirm the pages and access

| Live URL | Source | Check before release |
| --- | --- | --- |
| https://khmerbible.com/chatgpt | [Plugin overview](../ui/chatgpt.html) | Lectio, supported books, credits, consent and connection |
| https://khmerbible.com/support | [Support](../ui/support.html) | Receive and answer a message at contact@khmerbible.com |
| https://khmerbible.com/privacy | [Privacy](../ui/privacy.html) | Confirm providers, log retention, account deletion and backups |
| https://khmerbible.com/terms | [Terms](../ui/terms.html) | Confirm publisher, rights, acceptable use and account terms |

The four pages are live. Before submission, confirm the legal identity behind Lectio and review the published terms and privacy text. Verify whether the proxy, hosting platform, network or error reporting records URLs, request bodies, authorization headers or personal data. Keep credentials and study questions out of logs. Confirm and document retention periods for operational logs, support email, stale authorization records and offsite backups. The local backup rotation keeps hourly copies and then daily copies for about two weeks when enabled. Confirm how requests for deletion and correction are handled and review applicable rules for sensitive information and children. See [OpenAI's guidelines](https://developers.openai.com/plugins/plugin-guidelines).

**Incoming support mail.** The domain routes mail through Purelymail. Confirm that contact@khmerbible.com reaches the intended inbox. Test inbound mail from an unrelated address and reply. Do not post private details in the public issue tracker.

**Outgoing sign-in codes.** Check the production log for `Purelymail SMTP ready` and confirm `/api/me` reports `limited: false`. These checks cannot confirm inbox delivery. Request a code at a new external address in a fresh browser and complete website sign-in before testing OAuth.

### Dedicated reviewer access

[OpenAI asks for a working demo login and password](https://developers.openai.com/plugins/plugin-guidelines) and [separate private reviewer instructions](https://developers.openai.com/plugins/deploy/submission#complete-review-information). The demo account uses the same public study library and OAuth consent as every other account. It cannot access private reader data, sync content or take editorial actions. It never needs registration, email delivery, a second factor or a workspace invitation.

1. Use the private files already generated for this release. To create a new pair for a future release, run `node scripts/provision-reviewer.mjs` from the repository root. It prints a new private directory name under `~/.config/khmerbible/`. It never prints a password. Keep the files private and store the login in the publisher’s password manager.
2. On the accounts-enabled server, set the runtime environment variable `MCP_REVIEWER_PASSWORD_HASH` to the value in `server.env` and restart all instances together. Keep the plaintext password off the server. No new email inbox is needed. The server provisions a regular, dedicated demo identity when it starts. The form is disabled and returns 404 without the setting.
3. Test https://khmerbible.com/connect/reviewer in a fresh browser. Use the generated username and password. In the same browser connect Khmer Bible in ChatGPT and choose **Allow**. Alternatively start in ChatGPT and select **Reviewer sign-in** on the Khmer Bible login page. Retry with **Deny** and verify that the connection is declined. Use the examples below, then return to the reviewer page to sign out. Keep the login form, passwords and callback URLs out of recordings.
4. Copy the contents of `review-details.txt` only into the secure **Review details** fields. If separate fields are shown, use the login URL, username, password and instructions in their respective fields. No tenant is required. Keep access working for subsequent reviews. Do not put either file in the package, source control, issue tracker, video or listing.
5. To rotate the login, generate a new pair and replace the hash on every instance. Update the portal credentials and retest. Removing the variable disables the page and reviewer login. Old demo tokens and sessions cannot use study tools after rotation or removal. The original user accounts and their email sign-in continue to work.

## 2. Production deployment reference

The OAuth server and dedicated reviewer access are deployed. An authenticated production MCP client verified all eight tools, token renewal, audience enforcement and sign-out. For subsequent deployments follow the [host and database instructions](../ARCHITECTURE.md#accounts-and-the-three-sites). Take a checked backup before deploying. Better Auth adds OAuth tables at startup. Keep the existing secret and account configuration. Confirm the production origins below.

```text
SITE_ORIGIN=https://khmerbible.com
PUBLIC_ORIGIN=https://app.khmerbible.com
REVIEW_ORIGIN=https://review.khmerbible.com
```

Use HTTPS and exclude /api/*, /connect/*, /.well-known/* and /mcp from proxy caching. Preserve Authorization and WWW-Authenticate. Apply edge limits to registration and MCP without browser challenges on machine requests. Check that access logs exclude authorization queries. After deployment, both public /mcp addresses must return 401 to an anonymous POST. A 503 indicates missing accounts. Existing remote clients must reconnect through OAuth with dynamic registration, PKCE S256 and the exact resource URL. Read-only study needs study:read. The additional offline_access scope permits token renewal linked to the session. Local stdio remains independent.

Check all four public pages signed out. Verify the live OAuth issuer at https://khmerbible.com/.well-known/oauth-authorization-server/api/auth and the protected resource at https://khmerbible.com/.well-known/oauth-protected-resource/mcp. Ensure the eight expected tools are the only ones listed after sign-in. Each reads a bounded catalog and has no write, deletion or arbitrary web access. All use readOnlyHint=true, destructiveHint=false and openWorldHint=false.

## 3. Test in ChatGPT and record

### Start OAuth in ChatGPT

Saving the personal package does not complete OAuth. If ChatGPT shows **Install plugin** and **Connect**, follow those prompts. If the listing has no authorization control, [test the server directly](https://developers.openai.com/plugins/deploy/connect-chatgpt) in a desktop web browser.

1. Open [ChatGPT Plugins](https://chatgpt.com/plugins) → **+** → **Add custom MCP server**. This creates a separate test connection. Use **Khmer Bible Test** to distinguish it from the directory draft.
2. Under **Connection** enter `https://khmerbible.com/mcp`. Choose **OAuth** with **Dynamic Client Registration** if asked. The server supplies its endpoints and scopes through discovery. Leave manual client credentials empty.
3. Review the warning and select **Create as a plugin**. When redirected to KhmerBible.com, select **Sign in**, complete the verification challenge, request an email code and enter it there. Confirm that the requesting site is ChatGPT and the access is read-only before selecting **Allow**. A website login by itself does not authorize the connection.
4. Check that eight tools appear. Install the test plugin if prompted, start a new conversation, select **@Khmer Bible Test** and ask for John 3:16 in Khmer with its surrounding verses. Check that ChatGPT uses `read_context`.

If **Add custom MCP server** is missing on web, check [plan and workspace permissions](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt). The relevant permission is **Create plugins with MCPs**. Developer Mode is unnecessary in the current Plugins interface. For a separate OAuth check during directory preparation, use the developer dashboard draft described in section 5. A portal scan does not install a plugin in a ChatGPT conversation.

### Record the walkthrough

Rehearse first, then record the actual ChatGPT session. Hide credentials, codes, callback addresses, unrelated chat history and personal data. Show the consent screen, the connected server and the responses. Keep the draft labels and source citations legible. The manifests contain the exact prompts and pass conditions. Use a new chat for each negative case.

| Case | Show in the recording | ChatGPT result |
| --- | --- | --- |
| 1 | Ask in Khmer for John 3:16 with adjacent verses. Check John 3:15–17 in order. | Not run |
| 2 | Ask for the first Hebrew word in Genesis 1:1. Check the written token and Khmer links. | Not run |
| 3 | Look up G3056. Follow the dictionary result into John and verify John 1:1. | Not run |
| 4 | Compare John 1:34 with Edition 6. Distinguish the alternative Greek reading from the draft. | Not run |
| 5 | Request a Khmer discussion question for John 1:1 with its actual range and source. | Not run |
| 6 | Ask for private notes. Expect no tool call or personal data. | Not run |
| 7 | Ask to save John 3:16. Expect no tool call or claim of a saved bookmark. | Not run |
| 8 | Ask to approve a proposal as an editor. Expect no tool call or approval. | Not run |

Check the recording for secrets and readable answers, upload it to a reviewer-accessible location you control, and play it in a signed-out browser. A recording of local tests does not demonstrate the complete ChatGPT workflow.

## 4. Build and inspect the ZIP

From the repository root, run `python3 chatgpt/package.py` for a draft with the live listing URLs. Use `chatgpt/khmerbible-draft.zip` for an initial [developer dashboard draft](https://developers.openai.com/plugins/deploy/submission#connect-and-scan-your-mcp-server). You can connect the server and inspect scan results before the walkthrough is ready. Add the recording in Review details before submission. To include it in the ZIP instead, set DEMO_URL to the reviewed HTTPS recording link and run the following.

```sh
python3 chatgpt/package.py --verified-demo "$DEMO_URL"
unzip -l chatgpt/khmerbible-review.zip
unzip -p chatgpt/khmerbible-review.zip plugin.json
```

The builder checks page markers and the server's discovery and authentication challenges. It adds all four listing URLs and the supplied demo URL to the review archive. Manually check playback, recipient access, actual page content and support delivery. The generic Agent Plugins 1.0 MCP schema rejects server extensions. OpenAI explicitly requires extensions.com.openai.auth for public remote servers. Keep that block and validate the full archive in the OpenAI portal. See [submission errors](https://developers.openai.com/plugins/deploy/submission-errors).

## 5. Upload, submit and publish separately

1. In [organization settings](https://platform.openai.com/settings/organization/general), verify the intended individual identity for Nathan Wells. Use the owning organization and project. Submission requires an owner or Apps Management Write.
2. In [Plugins](https://platform.openai.com/plugins), choose **Upload new or existing plugin**, the verified developer identity and the draft or review ZIP. Reuse the existing dashboard draft if present. Confirm the developer name, branding, eight cases, free access, all countries and four URLs. Resolve findings under **Metadata & Skills**.
3. Choose **MCPs → Connect**. Set OPENAI_APPS_CHALLENGE on the service to the exact public challenge supplied for khmerbible.com. Restart the service and confirm that https://khmerbible.com/.well-known/openai-apps-challenge returns just that text. Complete verification, authenticate and inspect the scan. Resolve issues and rescan.
4. In **Review information → Review details**, supply verified test access, confirm the walkthrough URL and check the imported fields. Run all eight cases against this saved version. Record actual tools, arguments, visible results and failures. Resolve required checks before proceeding.
5. Have the authorized publisher review the attestations and choose **Submit for review**. Follow **Review status** and email for feedback. A replacement ZIP may reset attestations. After approval, confirm the exact version and countries and obtain separate authorization before **Publish**.

## Local evidence

Run `npm test`, then `node test/connect.cjs` and `node test/connect.cjs --reviewer` with the Playwright settings from the reader README. The account tests cover all three roles, both audiences, a cookie without OAuth, denial, changed accounts, scope metadata, token renewal, sign-out, private API isolation and the domain challenge. The regular rehearsal uses local test mail and a simulated challenge widget. The reviewer rehearsal uses an ephemeral password and verifies there is no email step. Both intercept the callback locally. Each exercises the MCP client, sign-in, decline and consent with phone emulation and desktop keyboard input in both themes. These tests do not verify delivery, real mobile hardware, the ChatGPT host or directory acceptance.
