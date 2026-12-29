> **Support independent research (one-time or monthly):** [Sponsor on GitHub Sponsors](https://github.com/sponsors/staccDOTsol)

# Which Node runtime fits Knolo?

The CLI's Node minimum can mislead an agent choosing a runtime for an adapter. This portable Knolo pack checks **12 exact workspace versions** against public npm records. It distinguishes a version that meets a declared range, one outside it, a missing declaration, and an unavailable release.

On **December 28, 2026 UTC**, eight releases declared ranges. Three published packages omitted `engines.node`. The source for `@knolo/openclaw@0.1.0` required Node 24.16.0 or later, but both the exact public npm endpoint and its package index returned HTTP 404. Upgrading Node alone would leave that question unresolved.

## Reproduce a decision

Use Node 20 or later and npm. Only the install and optional refresh need a network connection.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run fit -- v22.24.0 @knolo/cli n8n-nodes-knolo @knolo/mastra
npm run why -- @knolo/openclaw
```

`fit` checks the direct npm ranges and lists matching releases from the sampled LTS lines. Omit the arguments to evaluate the running Node version against all twelve. Exit 1 signals at least one unresolved or incompatible selection, including a missing declaration. A match leaves host requirements, transitive dependencies, peer versions and runtime behavior to check separately.

`why` retrieves the corresponding note over stdio MCP. To take a new answer to another machine, choose a fresh output directory.

```sh
npm run why -- @knolo/mastra --save mastra-result
./node_modules/.bin/knolo receipt verify mastra-result/receipt.json --pack mastra-result/skills.v5
./node_modules/.bin/knolo receipt cite mastra-result/receipt.json --pack mastra-result/skills.v5
```

## Verify the included answer

The query `openclaw runtime` returned one hit. Check the original, caller-redacted [receipt](proof/receipt.json) against [the image](proof/skills.v5).

```sh
./node_modules/.bin/knolo receipt verify proof/receipt.json --pack proof/skills.v5
./node_modules/.bin/knolo receipt cite proof/receipt.json --pack proof/skills.v5
```

| Pin | Value |
| --- | --- |
| SHA-256 | `267c56edcd13ee59e084bf4f1a369bd440c8c7a705b88b6d50f1e9e44f7b9806` |
| stateRoot | `sha256-58bda5deca6f0f8b4999670fe450ca8ebb68251cf192ea1512c4f4b19b025b81` |

`npm test` compares both CLI outputs byte for byte with [verify](proof/verify.json) and [cite](proof/cite.json). It independently mounts a copy with the supplied read-only [policy](proof/policy.json), runs `knolo_verify` and `knolo_status`, then searches and reads every note. It checks each top hit against text derived from the catalog and checks the saved answer's object ID. Every note includes the catalog digest. A receipt checks integrity, authorization and query replay. It cannot establish the accuracy or continued availability of external records.

## Rebuild or refresh

The [catalog](catalog.json) contains selected manifest fields from [Knolo at 386962e](https://github.com/HiveForensics-AI/knolo-core/tree/386962ea771253944ed2f33ac99b098270770d76/packages), exact public npm URLs and published integrity fields, plus versions from the [Node release index](https://nodejs.org/dist/index.json) and [LTS calendar](https://github.com/nodejs/Release/blob/main/schedule.json). Each LTS line contributes its most recent tagged LTS release at capture. The catalog describes that revision. It does not track moving npm tags.

```sh
# Offline rebuild using the original facts
npm run build -- rebuilt
npm test -- rebuilt

# Optional online recapture at the same source revision
npm run refresh -- current.json
npm run build -- current-proof current.json
npm test -- current-proof current.json
```

Use new paths on each run. Compare the catalogs to spot registry or LTS changes. Build creates an isolated home, renders only the twelve public notes, exports only the skills scope, mounts the copied image, and writes a fresh answer. Receipt IDs and times can change. The original proof stays intact.

The checker versions follow [challenge #294](https://github.com/HiveForensics-AI/knolo-core/issues/294). They are `@knolo/box@0.1.2`, `@knolo/mcp@0.2.4` and `@knolo/cli@6.2.11`. The versions evaluated in the catalog come from the pinned workspace. The implementation follows Knolo's [pack sharing](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/docs/guides/pack-share-mount.md) and [receipt](https://github.com/HiveForensics-AI/knolo-core/blob/386962ea771253944ed2f33ac99b098270770d76/docs/guides/receipt-bundle.md) guides.

OpenAI Codex produced and tested the code and pack. Original code and notes use [Apache-2.0](LICENSE). Third-party tools retain their respective licenses.
