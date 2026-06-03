# Mole Security Audit Summary (V1.40.0, 2026-05-30)

## Protected Root Paths (Never Deleted)

```
/, /System, /bin, /sbin, /usr, /etc, /var, /private, /Library/Extensions
```

## Allowlisted Subpaths Under /private

```
/private/tmp, /private/var/tmp, /private/var/log,
/private/var/folders, /private/var/db/diagnostics,
/private/var/db/DiagnosticPipeline, /private/var/db/powerlog,
/private/var/db/reportmemoryexception
```

## Protected Categories (Fully Excluded)

| Category | Details |
|----------|---------|
| Keychain/credentials | All excluded |
| VPN/Proxy tools | Shadowsocks, V2Ray, Clash, Tailscale, AmneziaWG, WireGuard, NetworkExtension prefs |
| AI tools | Cursor, Claude, ChatGPT, Ollama |
| Codex Desktop | Runtime state and active VM/runtime cache |
| Container/VM runtimes | OrbStack active containers/machine images (`~/Library/Group Containers/*dev.orbstack`, `~/.orbstack`) |
| Browser history/cookies | Fully excluded |
| Apple-owned group containers | Including `group.com.apple.notes` |
| Time Machine data | Protected during active backups |
| `com.apple.*` LaunchAgents/LaunchDaemons | Fully excluded |
| User-owned `~/Library/LaunchAgents/*.plist` | Automation/config protected |
| iCloud Mobile Documents | Fully excluded |
| `~/Library/Messages/Attachments` | Protected |
| Developer state | `~/.cargo/bin`, `~/.rustup`, `~/.mix/archives`, `~/.stack/programs` preserved |

## Security Safeguards

- Path validation: rejects non-absolute paths, paths containing `..`
- Symlink handling: conservative, symlinks to system paths rejected
- Bundle ID matching: boundary-aware comparison (e.g., `com.example` won't match `com.example123`)
- System process protection: `force_kill_app()` refuses to terminate known system processes
- Dry-run: all destructive commands support `--dry-run`
- Operation log: `~/Library/Logs/mole/operations.log`
- sudo boundaries: same path validation gates apply even with sudo; sudo deletes route to Trash where possible

## Known Limitations

| Limitation | Severity |
|-----------|----------|
| Most cleanup flows are irreversible after confirmation | High |
| `mo analyze` deletes use Trash (safer), but other flows are permanent | Medium |
| Orphan data cleanup waits 30 days (heuristic) | Low-Medium |
| Supply chain: Homebrew install doesn't verify attestations | Medium |

## Best Practices

1. Always use `--dry-run` first to preview what will be deleted
2. `mo analyze` deletions use Trash -- prefer this for manual cleanup
3. `mo clean` is permanent after confirmation -- review carefully
4. `mo uninstall` routes to Trash where possible
5. Review the operation log at `~/Library/Logs/mole/operations.log` if unsure
