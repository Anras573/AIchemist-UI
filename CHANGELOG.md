# Changelog

## [1.4.0](https://github.com/Anras573/AIchemist-UI/compare/v1.3.0...v1.4.0) (2026-12-23)


### Features

* **settings:** let users show or hide right-panel tabs ([#300](https://github.com/Anras573/AIchemist-UI/issues/300)) ([d117b6c](https://github.com/Anras573/AIchemist-UI/commit/d117b6c5ed80c972e39a87c76ecb224f26013155))


### Bug Fixes

* **deps:** bump the agent-sdks group across 1 directory with 7 updates ([#299](https://github.com/Anras573/AIchemist-UI/issues/299)) ([231dc08](https://github.com/Anras573/AIchemist-UI/commit/231dc0871e8b62cd9a455dd1801dbda3b7be17c6))


### Performance Improvements

* **agent:** bound Ollama / OpenAI-compatible history replay ([#296](https://github.com/Anras573/AIchemist-UI/issues/296)) ([91542b1](https://github.com/Anras573/AIchemist-UI/commit/91542b19ab92bf851c069d81a7ae98fafe2679d1))
* remove synchronous child processes from the main process ([#293](https://github.com/Anras573/AIchemist-UI/issues/293)) ([d0d2fa7](https://github.com/Anras573/AIchemist-UI/commit/d0d2fa78e1329c045cbb7aa3d0a458b10b7ccc18))
* stop streaming deltas re-rendering the whole TimelinePanel ([#295](https://github.com/Anras573/AIchemist-UI/issues/295)) ([1da2895](https://github.com/Anras573/AIchemist-UI/commit/1da2895748ce7b1619be0517a99a7ad186f1f09c))

## [1.3.0](https://github.com/Anras573/AIchemist-UI/compare/v1.2.0...v1.3.0) (2026-11-08)


### Features

* **mcp:** opt-in live MCP registry in the Marketplace ([#199](https://github.com/Anras573/AIchemist-UI/issues/199)) ([#282](https://github.com/Anras573/AIchemist-UI/issues/282)) ([facbe8a](https://github.com/Anras573/AIchemist-UI/commit/facbe8ac0dd5fa1a07b24353e79ec127b14c1e55))
* **spending:** all-projects view, provider-reported cost, Copilot plan quota ([#274](https://github.com/Anras573/AIchemist-UI/issues/274)) ([3e58212](https://github.com/Anras573/AIchemist-UI/commit/3e582122a4f2c1114ab4b037d5254c06a5102cef))

## [1.2.0](https://github.com/Anras573/AIchemist-UI/compare/v1.1.2...v1.2.0) (2026-11-01)


### Features

* attach images and files to messages ([#269](https://github.com/Anras573/AIchemist-UI/issues/269)) ([bb54785](https://github.com/Anras573/AIchemist-UI/commit/bb54785eb199bb37da20c9a89d2727b280851f0b))
* **attachments:** send attached images to Ollama and OpenAI-compatible models ([#271](https://github.com/Anras573/AIchemist-UI/issues/271)) ([d1c2f8e](https://github.com/Anras573/AIchemist-UI/commit/d1c2f8ee10e74966ecf7a9d2143d5309c793a730))
* **attachments:** show inline image previews in sent messages ([#272](https://github.com/Anras573/AIchemist-UI/issues/272)) ([09291aa](https://github.com/Anras573/AIchemist-UI/commit/09291aa3b19217a2cc5aab6cd5527ce034727775))

## [1.1.2](https://github.com/Anras573/AIchemist-UI/compare/v1.1.1...v1.1.2) (2026-10-29)


### Bug Fixes

* **ui:** make native select dropdowns follow the app theme ([#263](https://github.com/Anras573/AIchemist-UI/issues/263)) ([7194db1](https://github.com/Anras573/AIchemist-UI/commit/7194db18fc10fadf555f64613b515e111ba4c58a))

## [1.1.1](https://github.com/Anras573/AIchemist-UI/compare/v1.1.0...v1.1.1) (2026-10-29)


### Bug Fixes

* **release:** keep v-prefixed tags without the component name ([#259](https://github.com/Anras573/AIchemist-UI/issues/259)) ([36c371e](https://github.com/Anras573/AIchemist-UI/commit/36c371ecc64605c3523fd5b17f6ceaf1ace1ae06))
* **updater:** don't surface a missing latest.yml as an error during release upload ([#257](https://github.com/Anras573/AIchemist-UI/issues/257)) ([5fe4e33](https://github.com/Anras573/AIchemist-UI/commit/5fe4e331e38181b496c2aa776cf4a6d2511db841))

## [1.1.0](https://github.com/Anras573/AIchemist-UI/compare/v1.0.3...v1.1.0) (2026-10-01)


### Features

* **canvas:** add host runtime + server SDK ([#232](https://github.com/Anras573/AIchemist-UI/issues/232)) ([bd4ff99](https://github.com/Anras573/AIchemist-UI/commit/bd4ff990cc415aa402b05e897395c1e4840ecac1))
* **canvas:** add persistence layer for canvas instances ([#221](https://github.com/Anras573/AIchemist-UI/issues/221)) ([#230](https://github.com/Anras573/AIchemist-UI/issues/230)) ([4b40ff0](https://github.com/Anras573/AIchemist-UI/commit/4b40ff0cf015a181eff106a8f5baed7e04e09b04))
* **canvas:** auto-select the canvas the agent called ([#245](https://github.com/Anras573/AIchemist-UI/issues/245)) ([#253](https://github.com/Anras573/AIchemist-UI/issues/253)) ([a9e16a3](https://github.com/Anras573/AIchemist-UI/commit/a9e16a3f3998e1209a082144bc627abe032f884b))
* **canvas:** create-canvas skill, agent awareness, auto-switch, checklist + markdown built-ins ([#240](https://github.com/Anras573/AIchemist-UI/issues/240)) ([bea3863](https://github.com/Anras573/AIchemist-UI/commit/bea3863205a36ba539097e71197877eb6f638065))
* **canvas:** list bundled create-canvas skill in Skills panel and / palette ([#252](https://github.com/Anras573/AIchemist-UI/issues/252)) ([f699312](https://github.com/Anras573/AIchemist-UI/commit/f69931205c7cbc72aa0716791994675e8f06c53f))
* **canvas:** per-canvas declared secrets ([#249](https://github.com/Anras573/AIchemist-UI/issues/249)) ([#254](https://github.com/Anras573/AIchemist-UI/issues/254)) ([6c6762d](https://github.com/Anras573/AIchemist-UI/commit/6c6762d7e42d4dafa5f5cf1f73a1a3a6bc704f3b))
* **canvas:** pop-out canvas windows ([#255](https://github.com/Anras573/AIchemist-UI/issues/255)) ([11f9963](https://github.com/Anras573/AIchemist-UI/commit/11f99633f0dacfa19839cae324be55e204ddda2f))
* **canvas:** server → agent messaging (ctx.agent.send) ([#239](https://github.com/Anras573/AIchemist-UI/issues/239)) ([8acefb8](https://github.com/Anras573/AIchemist-UI/commit/8acefb8d29227dff96b6f147d0d2be288ed985cb))


### Bug Fixes

* **canvas:** reconcile host state after a rejected ctx.state write ([#241](https://github.com/Anras573/AIchemist-UI/issues/241)) ([774d96b](https://github.com/Anras573/AIchemist-UI/commit/774d96bf85f2aa7cd45b1598c0c74aaa9eb63dbb))

## [1.0.3](https://github.com/Anras573/AIchemist-UI/compare/v1.0.2...v1.0.3) (2026-09-25)


### Bug Fixes

* force silent install + relaunch on update ([#217](https://github.com/Anras573/AIchemist-UI/issues/217)) ([9a8a52f](https://github.com/Anras573/AIchemist-UI/commit/9a8a52ffdd5521d89c1bd5ef75397e3e03801307))

## [1.0.2](https://github.com/Anras573/AIchemist-UI/compare/v1.0.1...v1.0.2) (2026-09-25)


### Performance Improvements

* make live trace-transcript span building incremental ([#207](https://github.com/Anras573/AIchemist-UI/issues/207)) ([#211](https://github.com/Anras573/AIchemist-UI/issues/211)) ([c5280c8](https://github.com/Anras573/AIchemist-UI/commit/c5280c81e44216c66b0c3ba07c2da423c428be38))
* stop blocking the main process on synchronous file diffs ([#206](https://github.com/Anras573/AIchemist-UI/issues/206)) ([#209](https://github.com/Anras573/AIchemist-UI/issues/209)) ([1fde7d5](https://github.com/Anras573/AIchemist-UI/commit/1fde7d55561cf82c9acd25fb7570f3401d8229a9))
* virtualize TimelinePanel message rendering with react-virtuoso ([#208](https://github.com/Anras573/AIchemist-UI/issues/208)) ([#212](https://github.com/Anras573/AIchemist-UI/issues/212)) ([4d8e0cc](https://github.com/Anras573/AIchemist-UI/commit/4d8e0ccc542acc85dadda8380cde3a91a02fb7a7))

## [1.0.1](https://github.com/Anras573/AIchemist-UI/compare/v1.0.0...v1.0.1) (2026-08-27)


### Bug Fixes

* **release:** target existing published release for electron-builder assets ([#201](https://github.com/Anras573/AIchemist-UI/issues/201)) ([1c9f637](https://github.com/Anras573/AIchemist-UI/commit/1c9f63724a7a1187a14409c7f31b17bd3b4ce951))

## 1.0.0 (2026-08-27)


### Features

* **acp:** add Agent Client Protocol provider (MVP) ([fbfbfee](https://github.com/Anras573/AIchemist-UI/commit/fbfbfee8be38974931a767f7ec8a459a3480e26a))
* **acp:** add Agent Client Protocol provider (MVP) ([61263b1](https://github.com/Anras573/AIchemist-UI/commit/61263b11f4970ef6142afc97bbe44cd2182969f7))
* **acp:** add mock ACP agent for end-to-end smoke testing ([179a8c1](https://github.com/Anras573/AIchemist-UI/commit/179a8c1c2dc958f08ac2ed45904c05286a1f08db))
* add Agents & Skills panel to ToolStrip ([219f004](https://github.com/Anras573/AIchemist-UI/commit/219f004b33ad2a6ea1f09754922f9d0f23e189d0))
* add CI status badges to GitHub PR rows ([820fafb](https://github.com/Anras573/AIchemist-UI/commit/820fafb85421822ab7da70ec393caab48c26aba5))
* add GitHub PR and issues panel in context sidebar ([#25](https://github.com/Anras573/AIchemist-UI/issues/25)) ([bc5a0b0](https://github.com/Anras573/AIchemist-UI/commit/bc5a0b0baed0b8598b76e7f2c3ea981e1a10c87f))
* add MCP Servers panel to context sidebar ([7c3489a](https://github.com/Anras573/AIchemist-UI/commit/7c3489a20e6fb9dfaa5340d9e3e1cfb509262c2b))
* add worktree-backed sessions ([a412110](https://github.com/Anras573/AIchemist-UI/commit/a412110e38ff35c791d0cbdfa005c062c6860469))
* **agent:** add ask_user MCP tool for interactive questions ([a1f22fa](https://github.com/Anras573/AIchemist-UI/commit/a1f22faef471f5b5dd545eba3791e8dc5e59d2e8))
* **agent:** add local to settingSources and apply to agent discovery ([07b6c3d](https://github.com/Anras573/AIchemist-UI/commit/07b6c3d127c909824d687e808a35a01ad535ba41))
* **agent:** allow Skill and Agent tools in Claude queries ([9cfb31d](https://github.com/Anras573/AIchemist-UI/commit/9cfb31de46990310abff7a6a9bdfad98b0392c38))
* **agent:** enable settingSources for Claude auto-discovery ([fb7e10f](https://github.com/Anras573/AIchemist-UI/commit/fb7e10ffee3070808affe8abf90d51346ae2890d))
* **agent:** instruct Claude to always use ask_user for questions ([8e603f9](https://github.com/Anras573/AIchemist-UI/commit/8e603f955edb4240c146c82a1c69b3a87bda585b))
* **agents:** add read-only agent viewer with rendered markdown ([8b97ccc](https://github.com/Anras573/AIchemist-UI/commit/8b97ccc71e1c717437f0c979b3ec16d56730cb1a))
* **agents:** identify plugin-sourced SDK agents with plugin name badge ([401f450](https://github.com/Anras573/AIchemist-UI/commit/401f4507f1dbfd0ade9f6be60f7d67a2f03bcbd6))
* **agents:** in-app edit, create, and delete for agents and skills ([cda53c4](https://github.com/Anras573/AIchemist-UI/commit/cda53c495e1f25e436418501fad931f411bdd5ee))
* **agents:** show source label in agent picker dropdown ([c287a0b](https://github.com/Anras573/AIchemist-UI/commit/c287a0b47b5653e0f977d880884fdcc131839b62))
* **approval:** add Allow for session / Allow for project options ([01d9aa1](https://github.com/Anras573/AIchemist-UI/commit/01d9aa17e7becb931525dcb75c61a70f9f36e2d4))
* **changes:** add Changes panel with session diffs and git diff ([69ad17b](https://github.com/Anras573/AIchemist-UI/commit/69ad17b3cf3441f1fa3a880a42b453cd6cd7d10c))
* **changes:** collapse file entries by default; show new file content for untracked files ([efd80a5](https://github.com/Anras573/AIchemist-UI/commit/efd80a5093d498333e4aa83b1fdfffcea4ea6fa1))
* **changes:** parse git diff into per-file collapsible entries ([152163c](https://github.com/Anras573/AIchemist-UI/commit/152163cb3f53860eaf1b0d4190aec9d3aa4d73f7))
* **changes:** show +added/-removed line counts on diff file headers ([25e77b3](https://github.com/Anras573/AIchemist-UI/commit/25e77b382ea56ce5ffe9510d230555003346bd12))
* **changes:** show binary file label instead of diff for binary files ([bd4ae1c](https://github.com/Anras573/AIchemist-UI/commit/bd4ae1c4796687d6ed27666e2b9aeb1d2bcd24a0))
* **codex:** add Codex app-server client ([#128](https://github.com/Anras573/AIchemist-UI/issues/128), 2/4) ([#148](https://github.com/Anras573/AIchemist-UI/issues/148)) ([74e99aa](https://github.com/Anras573/AIchemist-UI/commit/74e99aa501b9f537a7d4fadbe22c17b4c1757d90))
* **codex:** add stdio JSON-RPC peer ([#128](https://github.com/Anras573/AIchemist-UI/issues/128), 1/4) ([#146](https://github.com/Anras573/AIchemist-UI/issues/146)) ([dc06476](https://github.com/Anras573/AIchemist-UI/commit/dc06476d20196ad46ba8b5d0abd1107114c88fc1))
* **codex:** app-server transport switch + interactive approval bridging ([#128](https://github.com/Anras573/AIchemist-UI/issues/128), 4/4) ([#152](https://github.com/Anras573/AIchemist-UI/issues/152)) ([7932d6e](https://github.com/Anras573/AIchemist-UI/commit/7932d6e58eed9f2f731f3e6b42b75cd8df8bd61e))
* **codex:** close skills/agent parity gaps ([#124](https://github.com/Anras573/AIchemist-UI/issues/124)) ([#141](https://github.com/Anras573/AIchemist-UI/issues/141)) ([6949971](https://github.com/Anras573/AIchemist-UI/commit/694997171e958ca0a4aecfa06ee20fea6905b137))
* **codex:** inject AIchemist-managed MCP servers ([#127](https://github.com/Anras573/AIchemist-UI/issues/127)) ([#144](https://github.com/Anras573/AIchemist-UI/issues/144)) ([c5df5cb](https://github.com/Anras573/AIchemist-UI/commit/c5df5cb870469b1ea20737f24476e78c459051a8))
* **codex:** migrate provider to @openai/codex-sdk ([#140](https://github.com/Anras573/AIchemist-UI/issues/140)) ([06c3984](https://github.com/Anras573/AIchemist-UI/commit/06c3984d262284c095996d6e2f25db1f6f9686af))
* **codex:** resolve the bundled binary for the app-server transport ([#153](https://github.com/Anras573/AIchemist-UI/issues/153)) ([ad3060a](https://github.com/Anras573/AIchemist-UI/commit/ad3060a147523b7b4bb120f5a14e2f2d9360344b))
* collapsible right pane in SplitPane ([d800920](https://github.com/Anras573/AIchemist-UI/commit/d8009204f387b23e29e0d8d732aed47c42f565e0))
* **copilot:** add sub-agent support for GitHub Copilot provider ([28b2a66](https://github.com/Anras573/AIchemist-UI/commit/28b2a6669649eca03b8456fa54132594cc05da5a))
* **copilot:** emit SESSION_COMPACTION on session.compaction_complete ([d31ed2a](https://github.com/Anras573/AIchemist-UI/commit/d31ed2a5d8e4172b8a7434677ce6fb2342cddaaa))
* **copilot:** expose ask_user tool to Copilot provider ([4be3000](https://github.com/Anras573/AIchemist-UI/commit/4be30006a4b6fdc2a3d1f3dea3ce647c3e55641b))
* **copilot:** persist SDK session ID across app restarts ([0498edb](https://github.com/Anras573/AIchemist-UI/commit/0498edb446616878388fb42bcba383f430c18c51))
* **copilot:** surface reasoning tokens via assistant.reasoning_delta events ([b3ffc0d](https://github.com/Anras573/AIchemist-UI/commit/b3ffc0d3bd56a9f280c529edf315a26e67d3c878))
* dark mode / light mode / system theme ([87fb49c](https://github.com/Anras573/AIchemist-UI/commit/87fb49c48eb5601c08a8d08b5de1223e62d94412))
* derive ProjectConfig type from Zod schema (closes [#38](https://github.com/Anras573/AIchemist-UI/issues/38)) ([f384ff5](https://github.com/Anras573/AIchemist-UI/commit/f384ff5779f3408f3e4a5a1f3b96292ec928b4aa))
* file tree sorts folders first, then files (VS Code style) ([59f5161](https://github.com/Anras573/AIchemist-UI/commit/59f51616cee69699bee796841c5f34e3f2413f28))
* file viewer — click any file in the tree to preview it ([55233ad](https://github.com/Anras573/AIchemist-UI/commit/55233adbd7650db9974ffad3a4d769b4cf29ee52))
* implement GitHub REST IPC handlers (list PRs, issues, create PR, CI status) ([116d620](https://github.com/Anras573/AIchemist-UI/commit/116d620a6b61effd472eefe271bc7721d5768157))
* implement GitHub REST IPC handlers (list PRs, list issues, create PR, CI status) ([a544203](https://github.com/Anras573/AIchemist-UI/commit/a54420351555e6446ccaa6472cf60b2aeda5067d)), closes [#12](https://github.com/Anras573/AIchemist-UI/issues/12)
* include ~/.claude/agents/ in Claude agent discovery ([7e99287](https://github.com/Anras573/AIchemist-UI/commit/7e99287910586c2f87477bc6306ad19b59521782))
* include ~/.claude/skills/ in skill discovery ([94056f7](https://github.com/Anras573/AIchemist-UI/commit/94056f7c44e51266f2e4244f3df7bdce163d8c06))
* initial commit ([61fdc7c](https://github.com/Anras573/AIchemist-UI/commit/61fdc7c945acb2afbf5f1c83c0e342f25ff8af6e))
* **input:** add slash command palette for skills and actions ([4bea68d](https://github.com/Anras573/AIchemist-UI/commit/4bea68dffcc5afa2d9a31943e2f993a78ac040be))
* **input:** move model selector into the send message bar ([a7ddeeb](https://github.com/Anras573/AIchemist-UI/commit/a7ddeeba492de3c69ad23b1b58011995903f88ff))
* issue → session context linking ([#19](https://github.com/Anras573/AIchemist-UI/issues/19)) ([1094406](https://github.com/Anras573/AIchemist-UI/commit/10944064788e2ea8eb1be1c42e961bc8cb2b7615))
* JetBrains-style tool strip for context panel ([170e879](https://github.com/Anras573/AIchemist-UI/commit/170e879bb59f8c0c7f632af311bfdc95c84bf7bb))
* load conversation history when switching sessions ([dba20ec](https://github.com/Anras573/AIchemist-UI/commit/dba20ecf996927be806fc485f18d6c9dedfabb5e))
* **mcp:** add AIchemist-managed MCP servers (~/.aichemist/mcp.json) ([014bc50](https://github.com/Anras573/AIchemist-UI/commit/014bc50875d959572e2f708bf2e33105e6fc675e))
* **mcp:** add health probing and per-session disable for managed servers ([21837dd](https://github.com/Anras573/AIchemist-UI/commit/21837ddb8111a9a319957c9032a3c385b0520ea6))
* **mcp:** add MCP server config editor dialog ([9bbbb7a](https://github.com/Anras573/AIchemist-UI/commit/9bbbb7a53925839224611ecbac891b044db08b0b))
* **memory:** add read-only Memory tab to context panel ([b022ac9](https://github.com/Anras573/AIchemist-UI/commit/b022ac9c0ff39581b4c71d4d67194065ddebd832))
* **messages:** stamp agent name on each assistant message ([ffe8497](https://github.com/Anras573/AIchemist-UI/commit/ffe849710e6fd4fe2a865cedc8c2aad6a5ef646a))
* model picker — Anthropic + dynamic GitHub Copilot models ([6b4baa8](https://github.com/Anras573/AIchemist-UI/commit/6b4baa892140f961e338246b5bb3b8376947a4d6))
* move collapse toggle into ContextPanel tab ribbon ([b832105](https://github.com/Anras573/AIchemist-UI/commit/b83210562c2c4109410247b8e439ea2562dabfdc))
* **ollama:** add delegate_task tool for multi-model task delegation ([6646ce3](https://github.com/Anras573/AIchemist-UI/commit/6646ce34ece4673072d961594d7f875aea0d4b04))
* per-session model selection ([6c1f632](https://github.com/Anras573/AIchemist-UI/commit/6c1f63250771bbff6f8d879a2130e9d2765f10d8))
* **providers:** add availability probes for Claude/Copilot/ACP ([f2d848a](https://github.com/Anras573/AIchemist-UI/commit/f2d848a316a3cd301352743aa2cc9b7ba17643b4))
* **providers:** add SDK availability probes ([d2781fd](https://github.com/Anras573/AIchemist-UI/commit/d2781fdebaaeec9b11a968c11e891780cb28fcdd))
* **providers:** allow users to disable providers app-wide ([5a89256](https://github.com/Anras573/AIchemist-UI/commit/5a8925658ad806eb4539a18d819ae6950ab14721))
* render assistant messages as Markdown ([034ad92](https://github.com/Anras573/AIchemist-UI/commit/034ad924fae900217400f618c8c61b57ea2aeb5c))
* render memory files as markdown instead of syntax-highlighted code ([07bece7](https://github.com/Anras573/AIchemist-UI/commit/07bece723912f4d7f45c978e5b8c032a99c4ce01))
* **session:** lock provider at creation to prevent cross-SDK context loss ([ebce0f7](https://github.com/Anras573/AIchemist-UI/commit/ebce0f776cb9002238d74dbaf5ea19c458a6a39e))
* **sessions:** persist selected agent to SQLite ([71ec8e3](https://github.com/Anras573/AIchemist-UI/commit/71ec8e32584f746d4d5f0fa09e83b7e41f0ed18f))
* **session:** surface default provider in new-session affordances ([bbd0da3](https://github.com/Anras573/AIchemist-UI/commit/bbd0da398bc1fa889dafc623be5e6f5f623dd37e))
* **settings:** add project settings sheet ([2f58451](https://github.com/Anras573/AIchemist-UI/commit/2f58451bddba4fd943a14951c1b2cc0adf3c2ed1))
* show current model badge in active session tab ([0acfba3](https://github.com/Anras573/AIchemist-UI/commit/0acfba3f3bc3f79a970b7e44eb95dfa6f392c707))
* **skills:** add read-only skill viewer with rendered markdown ([698a781](https://github.com/Anras573/AIchemist-UI/commit/698a78144ed5f5808ebd402d3fe9f7b76d9285f5))
* **skills:** add search input to skills panel ([0789962](https://github.com/Anras573/AIchemist-UI/commit/0789962f63741a44d3e858c8c8ec5eaf64360986))
* **skills:** add source filter chips to skills panel ([5890a97](https://github.com/Anras573/AIchemist-UI/commit/5890a97153171e7eebca46eb077575e4420e2941))
* **skills:** discover Claude Code plugin skills ([678c8e3](https://github.com/Anras573/AIchemist-UI/commit/678c8e3d43b47ab81320c7aa9ada94fbaeb15de7))
* **skills:** discover Copilot CLI skills (user dir + plugins) ([e7e956b](https://github.com/Anras573/AIchemist-UI/commit/e7e956b4dfbd78f43f27a121a49a1a957d88e53f))
* **skills:** include plugin name in skill search ([481a99e](https://github.com/Anras573/AIchemist-UI/commit/481a99ee7436ab020257baab4d0ac8995a667f5a))
* **skills:** inject active skills into agent system prompt ([00a94ed](https://github.com/Anras573/AIchemist-UI/commit/00a94ed7d7360e993529be1814140e55e1e0d49f))
* **skills:** show plugin name on plugin skill badges ([fbd4bb6](https://github.com/Anras573/AIchemist-UI/commit/fbd4bb6dd8d86bc6c522e97a7ba4d11b15b67b68))
* **skills:** show skill source origin in panel cards ([f63c48b](https://github.com/Anras573/AIchemist-UI/commit/f63c48bbabe29cb688da5643283def0d6a9979a5))
* **terminal:** add interactive PTY-backed terminal ([404d6c0](https://github.com/Anras573/AIchemist-UI/commit/404d6c0b8398637289c0d64bc12ab2dd1312df37))
* **terminal:** scope copy to last command output and add tooltips ([53b1900](https://github.com/Anras573/AIchemist-UI/commit/53b1900b520069b11123d0573c5009b064758ded))
* **timeline:** show compaction boundary markers in chat ([1df51b4](https://github.com/Anras573/AIchemist-UI/commit/1df51b44d40142ca00c257217102ae86b2478d75))
* **traces:** add in-app performance tracing panel ([0423e82](https://github.com/Anras573/AIchemist-UI/commit/0423e825ba7304632c8a7bf35dc15c00f1af9a68))
* **traces:** read traces from on-disk session transcripts ([02edfce](https://github.com/Anras573/AIchemist-UI/commit/02edfced80db9520f65103437864cb94fe40e58c))
* **traces:** show skill/agent name in trace panel ([1fdfaa0](https://github.com/Anras573/AIchemist-UI/commit/1fdfaa032829f66538b6504dc7a9ffe7cdfe7ad8))
* **traces:** show tool args in trace panel ([d496d60](https://github.com/Anras573/AIchemist-UI/commit/d496d608ab709bed51c620a2a52122d243663a1d))
* **ui:** add macOS-style title bar ([18d4d08](https://github.com/Anras573/AIchemist-UI/commit/18d4d08948d107afc4829dc18524515cb6963601))
* **ui:** add tooltips across interactive controls ([fda913a](https://github.com/Anras573/AIchemist-UI/commit/fda913a21703d6a2225f83344f25665a5cbcc094))
* **ui:** expand command palette with actions and agent sub-page ([b17b472](https://github.com/Anras573/AIchemist-UI/commit/b17b472765606384df14ccf2d4f99c53c85a491d))
* **ui:** filter right-panel tabs by active session provider ([8180c73](https://github.com/Anras573/AIchemist-UI/commit/8180c73fdaa8fdda340cb74f3850089fbfda7ed1))
* **ui:** replace ApprovalGate with Confirmation component ([5664c8a](https://github.com/Anras573/AIchemist-UI/commit/5664c8a46df171981f5b436ce1a3d4a6ca9ab9e1))
* **ui:** show agent badge on session tabs ([9426c0e](https://github.com/Anras573/AIchemist-UI/commit/9426c0eb785a4c2ccc97c0b6f679436de3a69177))
* **ui:** show Claude reasoning with Reasoning component ([cd19223](https://github.com/Anras573/AIchemist-UI/commit/cd19223eea891b5b7069a3e52103d9c8a9a59f0e))
* **ui:** show current git branch in input bar ([33e517c](https://github.com/Anras573/AIchemist-UI/commit/33e517c363ee408bd931e7557916440e0c046dbd))
* **ui:** show loading spinner while fetching agents in picker dropdown ([14c3435](https://github.com/Anras573/AIchemist-UI/commit/14c3435a8abbcb3a07872690a0d71b60d9fc9df0))


### Bug Fixes

* **acp:** address code review findings ([8d54089](https://github.com/Anras573/AIchemist-UI/commit/8d54089841ea98ef3297cbcfaa3d5c6a0e50e731))
* **acp:** harden subprocess env and make fs read async ([1700498](https://github.com/Anras573/AIchemist-UI/commit/1700498bc1681015f2add84a80d91d449ba91c9f))
* **acp:** persist acp_agent in ProjectConfig ([204347f](https://github.com/Anras573/AIchemist-UI/commit/204347f93623cbe5e1a7a6d19f290c01a403775b))
* add ai as devDependency and remove unused beforeEach import ([8152447](https://github.com/Anras573/AIchemist-UI/commit/8152447be0a01bc4b0a12a82d0a042f6fab2d049))
* add CSS for streamdown syntax highlighting token colors ([6f24ecc](https://github.com/Anras573/AIchemist-UI/commit/6f24eccabb6c623a5c750b5739d908c18d9f0bdf))
* address cache invalidation warnings ([770e8df](https://github.com/Anras573/AIchemist-UI/commit/770e8df7c4fca0983322ac153241d61b8e1f889a))
* address Copilot PR review comments ([6d9f405](https://github.com/Anras573/AIchemist-UI/commit/6d9f40593caedb2d3c74350bbfc04f024663f99a))
* address follow-up review feedback ([fa62332](https://github.com/Anras573/AIchemist-UI/commit/fa6233293a85965b894be8f1b6b6a833789bd9bb))
* address latest copilot review comments ([e5dc33d](https://github.com/Anras573/AIchemist-UI/commit/e5dc33d09646a1bcfbc0bd95f199688e8134d00f))
* address PR draft generation review feedback ([e30b34a](https://github.com/Anras573/AIchemist-UI/commit/e30b34abb88e96b5d65eea5b37792233c6843646))
* address PR review comments ([dcb2863](https://github.com/Anras573/AIchemist-UI/commit/dcb28633e928ecdf6aae7589341c8a403372bcb3))
* address remaining PR review feedback ([962450f](https://github.com/Anras573/AIchemist-UI/commit/962450f7405e1090d25189ba179c00d74e6497cb))
* address self-review findings in GitHub REST handlers ([a7131f4](https://github.com/Anras573/AIchemist-UI/commit/a7131f4a214b7499c00d9623c2dafc9a7fe7806e))
* address stale ipc dependency and test-only dependency scope ([62a3062](https://github.com/Anras573/AIchemist-UI/commit/62a30622a97240cdbe926e1ead11450d3d30c5d7))
* address worktree review feedback ([ae2e35c](https://github.com/Anras573/AIchemist-UI/commit/ae2e35c008ea9fa20092ec48ca471af8a97514f5))
* **agents:** correctly detect plugin agents from SDK using name prefix ([fbcaa05](https://github.com/Anras573/AIchemist-UI/commit/fbcaa053801bddcb6357a023199d07de1f56f69e))
* **agents:** load agent system prompt from .md file body ([d621bbb](https://github.com/Anras573/AIchemist-UI/commit/d621bbbd5fbe152a458cdeea06d49bdb860d630e))
* **agents:** pencil hidden for user-created agents; agent not used in turn ([b409c33](https://github.com/Anras573/AIchemist-UI/commit/b409c335d15e9887283016ebd6fd14ddf2f33e41))
* **agents:** show description in viewer for built-in agents without a file path ([b6bd7db](https://github.com/Anras573/AIchemist-UI/commit/b6bd7db7af22392085c882398d4d6ea6f33408ab))
* **agents:** stop overriding agent system prompt with default systemPrompt ([3c02161](https://github.com/Anras573/AIchemist-UI/commit/3c02161c218d1fdb0b9e3f2a67e071db00e7d186))
* **agent:** target ask_user instruction at AskUserQuestion specifically ([ab4573f](https://github.com/Anras573/AIchemist-UI/commit/ab4573ffc942e9a67d63f8561de84d5fab4dd250))
* align MCP panel test fixtures with session/project types ([ff58499](https://github.com/Anras573/AIchemist-UI/commit/ff58499df19ebe821f59296c5a3cdcc58373db23))
* auto-select next session on delete; fix misleading ProviderDropdown comment ([ba2df8f](https://github.com/Anras573/AIchemist-UI/commit/ba2df8fedb9e436fafc5836ab5ce74a6d6c3636e))
* capture built-in Claude Bash tool results in terminal ([7619f03](https://github.com/Anras573/AIchemist-UI/commit/7619f03076b42b1df6ffc81fcb51f7b0fa65387b))
* **changes:** improve git diff command to show all uncommitted changes ([02d053d](https://github.com/Anras573/AIchemist-UI/commit/02d053d6a2c164a014ff0e6ac9d4b499609b2ac3))
* **changes:** revert to allowedTools and intercept native Write/Edit tool calls ([46337e4](https://github.com/Anras573/AIchemist-UI/commit/46337e4e8cba54322f2b077ae739dbecaaf543c6))
* **changes:** use tools instead of allowedTools to restrict native Claude tools ([0ef3c7f](https://github.com/Anras573/AIchemist-UI/commit/0ef3c7f9de22297e66e497736749d3e4c59324b0))
* clamp truncated per_page to minimum 1 to guard fractional inputs ([b998412](https://github.com/Anras573/AIchemist-UI/commit/b998412e2e82dfc757a2ea61b77e0e85ac1e09d9))
* **claude-transcript:** encode all non-alphanumeric chars in sanitizeCwd ([b3a4fbf](https://github.com/Anras573/AIchemist-UI/commit/b3a4fbf3393ed897ee5b49c2dfb6c8c64966a401))
* **claude:** gate native tool calls through approval UI via PreToolUse hook ([4ceaecd](https://github.com/Anras573/AIchemist-UI/commit/4ceaecd4c4a195d403bd9d434627c9fb6825fab8))
* **claude:** remove thinking option — breaks streaming per SDK known limitation ([932a5f8](https://github.com/Anras573/AIchemist-UI/commit/932a5f883c64e117a9bfc6df7e38c00e2a1bcb0e))
* clear stale selected issue on reload; log getIssue error responses ([ab55b21](https://github.com/Anras573/AIchemist-UI/commit/ab55b212e5d0c6acaf389c704c761f61dfb186d6))
* code-review findings — injectable currentBranch, document pagination limit ([5c82e24](https://github.com/Anras573/AIchemist-UI/commit/5c82e24afd7dfba5cbade1e49838dbb8980b8c0e))
* **copilot:** inject selected agent prompt via systemMessage instead of rpc.agent.select ([5aaf982](https://github.com/Anras573/AIchemist-UI/commit/5aaf9820fc1717834c1fdd80c12a00082df83ac0))
* **copilot:** preserve conversation history across agent turns ([4083ce1](https://github.com/Anras573/AIchemist-UI/commit/4083ce185e52ac270e3e4367a68be9b33c8138e4))
* **copilot:** preserve session context across turns when no agent selected ([53a620e](https://github.com/Anras573/AIchemist-UI/commit/53a620eda98c05ec0ee97c7a0f4af07eaa66f8fd))
* **copilot:** strengthen ask_user system prompt instruction ([c5d60f5](https://github.com/Anras573/AIchemist-UI/commit/c5d60f5a03d5eda07c4d76798c868d171e126aa3))
* **copilot:** use replace mode and reset session on agent change ([562112d](https://github.com/Anras573/AIchemist-UI/commit/562112deff3be9b7896838044f8f615567c33ead))
* correct Copilot SDK event names for streaming responses ([5ddd5d6](https://github.com/Anras573/AIchemist-UI/commit/5ddd5d66bd6bc7a855eab6ec5ba9c8a4dad951ec))
* correct misleading JSDoc on httpError ([83cc4d2](https://github.com/Anras573/AIchemist-UI/commit/83cc4d2f394a5fd1c49766eeeb9fd47015ebc97b))
* design around macOS traffic lights in hiddenInset titlebar ([c506010](https://github.com/Anras573/AIchemist-UI/commit/c506010bbc9a561014beb463ded4154cd78b64d5))
* disable pointer events on hidden toolbar and delete button; tighten test assertion ([d8fb24a](https://github.com/Anras573/AIchemist-UI/commit/d8fb24ad7fb6644e70fca3a642833600dfe34116))
* expand project config validation logs ([#151](https://github.com/Anras573/AIchemist-UI/issues/151)) ([5a781db](https://github.com/Anras573/AIchemist-UI/commit/5a781db4c6da2aab1f4ba7bb289b6e4e8ad7d44f))
* extend vscode-jsonrpc exports patch to cover lib/* subpaths ([5a38748](https://github.com/Anras573/AIchemist-UI/commit/5a387482873f06d8843b1063d48532b7953a86f2))
* externalize ESM-only SDKs to prevent import.meta bundling failure ([4edc36e](https://github.com/Anras573/AIchemist-UI/commit/4edc36ee3bc44b88d4cf06d95dbcd9b73ae0cd09))
* forward delete-session cleanup options ([8bb23a6](https://github.com/Anras573/AIchemist-UI/commit/8bb23a66ebd7e2da24bb7a141f77de157f0a8dcd))
* gate PR generation on session status to prevent concurrent turn conflicts ([69c28c8](https://github.com/Anras573/AIchemist-UI/commit/69c28c803276f57fcb6cf43c1140ea70d8f0b78c))
* harden IssueLinkPicker availability reset logic ([c336fcd](https://github.com/Anras573/AIchemist-UI/commit/c336fcdad5e965235a713e977f1a03d7a9bdcf01))
* keyboard accessibility in IssueLinkPicker; reliable badge test ([2bdf124](https://github.com/Anras573/AIchemist-UI/commit/2bdf124181be21f11dec99c7e21074cd674fc8da))
* lazy-load issues in IssueLinkPicker on first dropdown open ([d8ef1c8](https://github.com/Anras573/AIchemist-UI/commit/d8ef1c8e5329228e9030359887f46d9a0e581fe4))
* lazy-load probes for issue dialog; expand sidebar test coverage ([ab21dc7](https://github.com/Anras573/AIchemist-UI/commit/ab21dc778c5dc0e11fab4ae84e0e787b44b48569))
* lock UI immediately on Generate click and guard setState after cancel/unmount ([7aae7de](https://github.com/Anras573/AIchemist-UI/commit/7aae7de4f212b975d607b41a6c45f69b1e6eba7e))
* log swallowed listSessions errors; add sidebar tests; delete dead SessionTabBar ([36ba2fa](https://github.com/Anras573/AIchemist-UI/commit/36ba2facafdbf5e10a75855efe46b66614aa4363))
* **memory:** add TTL eviction and session-delete cleanup for promise maps ([3cbb525](https://github.com/Anras573/AIchemist-UI/commit/3cbb525b54b755c3e738e2a9916e6d92cebbef5b))
* **ollama:** address Copilot review comments on delegate_task ([a546b60](https://github.com/Anras573/AIchemist-UI/commit/a546b600eb022b85995ce11eb7d70cb7cdb3f8a1))
* **ollama:** address second round of Copilot review comments ([8ef8d9c](https://github.com/Anras573/AIchemist-UI/commit/8ef8d9ca448a0497acf2a5d9fec095805335ec6c))
* **ollama:** handle tagged→untagged model resolution in resolveInstalledModel ([fb91b09](https://github.com/Anras573/AIchemist-UI/commit/fb91b09c04ecdedb35123f7866597826d95c329c))
* **ollama:** match any installed tag variant in resolveInstalledModel ([a9d541e](https://github.com/Anras573/AIchemist-UI/commit/a9d541e694337e9a3031f501e0840cf83dac5b27))
* **ollama:** prefer :latest over untagged exact match in resolveInstalledModel ([0443a75](https://github.com/Anras573/AIchemist-UI/commit/0443a75843301ce1ab2e9503ad92932e69144ee9))
* **ollama:** route unsupported tool calls through runTool for IPC/DB visibility ([7d24a80](https://github.com/Anras573/AIchemist-UI/commit/7d24a80970663022af8d74e4cda2486c5ebab414))
* patch vscode-jsonrpc to add ESM exports map ([a34c251](https://github.com/Anras573/AIchemist-UI/commit/a34c2517f3ff1f1b58e1f1203dc0a98f13dfab10))
* **perf+reliability:** L1 dir filtering, L3 startup key check, L4 Zod config validation ([d2544a9](https://github.com/Anras573/AIchemist-UI/commit/d2544a95af5a210c60efd6f1c5861cfcfe70fba0))
* **perf:** defer session hydration with useTransition to prevent render blocking (L2) ([62ee5cf](https://github.com/Anras573/AIchemist-UI/commit/62ee5cfed637d84f267ee63ba35b48961fd2bb3c))
* **persistence:** persist tool calls to SQLite throughout turn lifecycle ([5cb8912](https://github.com/Anras573/AIchemist-UI/commit/5cb89123ce03756f85a7a94bd9dd9c271843270e))
* preserve messages in mergeSessions to prevent race condition ([abfa464](https://github.com/Anras573/AIchemist-UI/commit/abfa464b610018c8663c50bd2bee126f66db2f82))
* **providers:** address PR [#5](https://github.com/Anras573/AIchemist-UI/issues/5) review findings ([2ece286](https://github.com/Anras573/AIchemist-UI/commit/2ece2868306c8ceda73ebe25d7a2ccb8350762cc))
* **providers:** probe Anthropic via /v1/messages, recognise OAuth login, fall back between auth headers ([2bc331b](https://github.com/Anras573/AIchemist-UI/commit/2bc331b85798363318f1a4c0155eed380021a9a5))
* **queue:** apply no-window pausedQueues guard to direct-turn failure path ([8d12bb9](https://github.com/Anras573/AIchemist-UI/commit/8d12bb99a4934e2c723dfd676f5ea247e5d3a1a4))
* **queue:** guard non-chat turns and prevent pausedQueues wedge when window is unavailable ([d2ac835](https://github.com/Anras573/AIchemist-UI/commit/d2ac83507664472a99de9ae9189c58a3caf2539a))
* **reliability:** guard against concurrent agent turns per session ([237d9d6](https://github.com/Anras573/AIchemist-UI/commit/237d9d6cacd70e6bf07815d5e84e2bd014602bbf))
* **reliability:** persist session status to DB and recover on startup (M3) ([644d673](https://github.com/Anras573/AIchemist-UI/commit/644d6737bab3aede8664258e9be3b8ec2d7eec8e))
* **reliability:** wrap all IPC handlers with error logging ([84f9449](https://github.com/Anras573/AIchemist-UI/commit/84f94497f1ee37de669559f6a98d4156694830e5))
* remove unused beforeEach import in EmptyStateNewSession.test.tsx ([e23a00f](https://github.com/Anras573/AIchemist-UI/commit/e23a00fd9044d779196674b6dd97d9b206116dac))
* **renderer:** resolve black screen caused by conditional useMemo in TimelinePanel ([#30](https://github.com/Anras573/AIchemist-UI/issues/30)) ([169ac6e](https://github.com/Anras573/AIchemist-UI/commit/169ac6eec411e666676b370de63bc8a9e38a1c8a))
* repair the entire tool execution + terminal flow ([281477f](https://github.com/Anras573/AIchemist-UI/commit/281477f4a9a7cd84d776d7c54963922739c9f7e8))
* resolve TS2352 errors in github.test.ts by casting mocks via unknown ([1af103e](https://github.com/Anras573/AIchemist-UI/commit/1af103e57948e7b2092417d267adb3b6ed27f98f))
* restore useState import in ContextPanel ([160ea53](https://github.com/Anras573/AIchemist-UI/commit/160ea5301f4697948be296393406d0a20787985d))
* scan for Title/Body markers in parseGeneratedPrDraft instead of assuming line 0 ([8a7def6](https://github.com/Anras573/AIchemist-UI/commit/8a7def60f030686892794137f754620383a93a16))
* **security:** prevent path traversal in file tools ([b60cc23](https://github.com/Anras573/AIchemist-UI/commit/b60cc231c599e9013682e7d5ba60b78d6e7dc01e))
* **sessions:** clear stale session on project switch; add empty state CTA ([45b4f7f](https://github.com/Anras573/AIchemist-UI/commit/45b4f7fe3d8b194a424c3a81337afc0fd4920496))
* set overridesBuiltInTool on web_fetch Copilot tool ([8ccff00](https://github.com/Anras573/AIchemist-UI/commit/8ccff00d0b8bb3e8825544fdcb3ea4630a4d9c1a))
* **skills:** handle YAML block scalar descriptions (| and &gt;) ([121ae27](https://github.com/Anras573/AIchemist-UI/commit/121ae27c2f138492a04b8c415c19029003e8abca))
* **skills:** widen source badge max-width from 80px to 140px ([225ad3d](https://github.com/Anras573/AIchemist-UI/commit/225ad3dff820f310e880d33cdf27ef513fb71bad))
* stabilize TimelinePanel compaction fallback ([e7de567](https://github.com/Anras573/AIchemist-UI/commit/e7de56725413641cf9315f7fa06d38b0bdfeca9a))
* stale request protection and unavailable state clears selection; drop redundant @testing-library/dom devDep ([3923b8c](https://github.com/Anras573/AIchemist-UI/commit/3923b8ca9e0e2eff74eb53af4d0bcd676dd90ba2))
* StrictMode-safe init guard; memoize projectSessions per group ([ffdc923](https://github.com/Anras573/AIchemist-UI/commit/ffdc9231c2efe17da29d79e1121d2514e1dac2b2))
* surface error for in-flight re-click and catch prompt-assembly throws ([04b121a](https://github.com/Anras573/AIchemist-UI/commit/04b121aed6ff6290268a0b964c87353ac9e08590))
* **terminal:** use Windows-appropriate shell and PATH on win32 ([9d2922d](https://github.com/Anras573/AIchemist-UI/commit/9d2922dcf421c527364ee7b03299e3c474c17a5a))
* **test:** re-query element inside waitFor to avoid stale DOM reference ([4c5e85a](https://github.com/Anras573/AIchemist-UI/commit/4c5e85ae4bedbbaaf9c92beb911fb1ef5eedf60b))
* **tests:** fix Windows path compatibility in tests and path validation ([ebe8468](https://github.com/Anras573/AIchemist-UI/commit/ebe846801ff89207bae243f4f3edc2edbc4e450a))
* **timeline:** show StreamingBubble from start of agent turn ([afd4fd4](https://github.com/Anras573/AIchemist-UI/commit/afd4fd4602ecbd0930efeaf8de62cc52d6e19172))
* **traces:** group Copilot turns by interactionId ([f66e1d9](https://github.com/Anras573/AIchemist-UI/commit/f66e1d9d190a8ec90092d7d600ec5375178b76c7))
* **ui:** guard against overwriting custom approval mode in command palette ([2eee763](https://github.com/Anras573/AIchemist-UI/commit/2eee763705efdb1c2cc011d420f29898a4a006e1))
* **ui:** highlight agent picker button when a non-default agent is active ([a8b5cdf](https://github.com/Anras573/AIchemist-UI/commit/a8b5cdf1fe660778c870527b70dde61484ddb4e6))
* **ui:** offset ProjectSettingsSheet below TitleBar drag region ([ed8b9bb](https://github.com/Anras573/AIchemist-UI/commit/ed8b9bb1f26d6d4038530913f03be7a691761058))
* **ui:** restore amber styling on approval confirmation card ([5e85a59](https://github.com/Anras573/AIchemist-UI/commit/5e85a59beda9226100450aac27265474ff3c2adb))
* **ui:** show current approval mode in command palette ([a29321c](https://github.com/Anras573/AIchemist-UI/commit/a29321c257a52e443677f8f16fa8d3ef19b439de))
* **ui:** use onClick instead of onSelect for agent dropdown items ([b89ba0e](https://github.com/Anras573/AIchemist-UI/commit/b89ba0edf65c8e33e44c92faf71af726c63e0149))
* use typeof type guard for args.limit to satisfy TypeScript narrowing ([b62a9b7](https://github.com/Anras573/AIchemist-UI/commit/b62a9b73eb91b71722919214ef37b06e3a519cb4))
* **ux:** warn before switching Copilot agents mid-conversation ([2ca4b19](https://github.com/Anras573/AIchemist-UI/commit/2ca4b1931c01210da9454c3bc6036fe4fc8ec99d))
* wire SESSION_TOOL_CALL and SESSION_TOOL_RESULT in useSessionEvents ([ded5258](https://github.com/Anras573/AIchemist-UI/commit/ded5258c7183d0e0cedb33e9fb1e5b0c620659ef))


### Performance Improvements

* memoize timeline rendering work ([2e999c6](https://github.com/Anras573/AIchemist-UI/commit/2e999c6d1123297f604d669132d2dc82dbcdb5ed))
* memoize TimelinePanel render computations ([d5a3874](https://github.com/Anras573/AIchemist-UI/commit/d5a3874a5bf89fca67d7abd21244a7dc9ab59848))
* select mergeSessions by slice in ProjectSidebar root component ([dc5ccd0](https://github.com/Anras573/AIchemist-UI/commit/dc5ccd0c64ebd1e897465115c369b89db7eb8218))
* single mergeSessions call on startup; scoped store selectors in sidebar ([4ff8b3a](https://github.com/Anras573/AIchemist-UI/commit/4ff8b3a6cb1beec22d3fa4fb8afa93a865e0b9d1))
