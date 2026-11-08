# Current handoff

The `master` branch is the preserved v1 game; the separate `rebuild/v2` branch and [rebuild plan](REBUILD_PLAN.md) are not the production game. Mode select now opens player-facing release notes from [the changelog source](src/playerChangelog.ts). Update that source with meaningful player-visible changes for each production release, newest first. [Codebase index](CODEBASE_INDEX.md) has the implementation and validation routes.

The optional local debug receiver already has health and recent-log endpoints, but it still needs a standards pass: its CORS policy is unrestricted, JSONL files have no retention, and a failed client health probe is silent. A browser event reached `/recent` through an ephemeral-port test proxy, and the game continued with the collector unavailable. Its fixed ports are listed as pending in the central port registry; check allocations before starting them and verify the direct path when hardening the setup.
