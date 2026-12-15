# RocketBids AI release 1.1

## Server rollout

1. Review the [test runs](https://github.com/JackDarip/rocketbids-earthwork-mcp/actions/workflows/test-sitework.yml). This change keeps the existing server address, domain verification, balance tool name and authentication. It revises tool descriptions for the shared server. Confirm the timing of any pending directory reviews before deployment. Keep the registry release separate.
2. Check whether Railway uses a Function or a Git deployment. For a Function use the tested single-file artifact from the matching GitHub Actions run, or run `node scripts/build-function.mjs` and deploy only `dist/function.tsx`. Tests run the single file with Bun and also check the identical bytes with Node. Verify the Bun runtime on Railway before directing traffic to the revision. A Git merge alone does not update a manually managed Function. Confirm release timing for all clients using the shared endpoint. Deploy the reviewed commit to the existing Railway service. Check that the running commit matches and the root health response reports 1.1.0 with exactly 12 tool names.
3. In [OpenAI Plugins](https://platform.openai.com/plugins), open the existing RocketBids AI entry, then MCPs → Issues → Rescan, if available. Check every tool separately. Fix any held tools on the server and rescan. [Update rules](https://developers.openai.com/plugins/deploy/submission).
4. Confirm 12 tools in the published client. Run the prompts below in clean conversations on desktop and mobile. Verify original and new results, links and assumptions. If an issue affects the original workflow, restore the previous Railway deployment and rescan. Preserve the endpoint and challenge value.

## Optional listing update

The server rollout works independently of the directory package. This directory contains package source, not an upload ZIP. The draft proposes US and Canada, with unit conversions and a US-only trench reference. Confirm territories in the dashboard. Keep the existing listing until the relevant tools pass.

Run the [tool selection checks](discovery.md). Run the five positive and three negative prompts in [plugin.json](plugin.json), verify them in ChatGPT and record a new walkthrough with sample inputs. The old video only covers balance and haul. Provide the accessible HTTPS video URL when building. From the repository root run `python chatgpt/build.py --video <walkthrough-URL>`, replacing the angle-bracketed value. The script reads the original 1.0.0 ZIP in Downloads or accepts `--original` with its path. It copies the original PNGs unchanged, packages the updated metadata, skill and server settings, and refuses to overwrite files. The packaging test uses fixtures. The portal performs the actual plugin checks.

Upload the resulting ZIP to the **existing** listing, inspect Metadata & Skills, review the imported test cases and recording, then submit the package revision. Publish the approved version. [Guidelines](https://developers.openai.com/plugins/plugin-guidelines).

## End-to-end checks

- **Grading** — “For 9 ft square cells, existing 102 and 99 ft and proposed 100 and 100 ft, at 25% shrink and swell, how much leaves?” Expect 6 bank CY cut, 3 compacted CY fill and 2.5 loose CY export.
- **Utilities** — “300 ft of vertical 3 ft wide trench, 8 ft deep, 14 in OD, 32 in total embedment, 15% shrink and 25% swell. Estimate backfill.” Expect 177.78 compacted CY. Ask for bedding separately with known below and above dimensions.
- **Paving** — “800 SY, 6 inches of compacted base at 2 short tons per CY and 3 inches of asphalt at 145 lb per cubic foot. No waste. Estimate both.” Expect 266.67 short tons of base and 130.5 short tons of mix.
- **Haul** — “3,000 bank CY, 25% swell, 12 CY trucks, 8 miles each way, 30 mph loaded and 35 empty, 5 minutes loading and 3 dumping, $120 per truck hour, no fee.” Expect 313 volume loads and about $23,609. Confirm weight limits separately.
- **Boundary** — Ask for a plan-file takeoff or a trench safety decision. The plugin must not invent quantities, classify soils or certify safety.

## Website verification

Open each formula link and verify the calculator and worked example match. Links identify the shared server with `utm_source=rocketbids_mcp`, `utm_medium=referral`, `utm_campaign=sitework` and the operation name in `utm_content`. No project inputs belong in a link. Do not count every shared-server visit as ChatGPT. Check referrers where available. No click is required to obtain an estimate.

The public connector page should replace the outdated “Once it is listed” line with “Open [RocketBids AI in ChatGPT](https://chatgpt.com/plugins/plugin_asdk_app_6b0baee1dd288191924179c89f134669) and enter your quantities.” Keep claims about other directories separate. After verification update its calculator count and examples. Check the site privacy description covers dimensions, elevations and material factors. Confirm the public pages still load the attribution and demo scripts after updates.
