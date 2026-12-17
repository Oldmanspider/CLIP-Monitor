Add Oldmanspider/CLIP-Monitor to usage

## Summary

```diff
 data/plugins/
+  Oldmanspider__CLIP-Monitor.yml
```

[CLIP Monitor](https://github.com/Oldmanspider/CLIP-Monitor) shows separate five-hour and weekly Codex quota averages across accounts in a local CLIProxyAPI v8 instance. It estimates time to the first pool-wide interruption using recent consumption and known resets. The DSH bundle uses the repository root, with no install script or external runtime dependencies.

## Evidence

- **Before:** No entry for `Oldmanspider/CLIP-Monitor` in this submission.
- **After:** One bilingual `usage` entry. The local DSH bundle registered its overlay and connection settings on DSH 0.3.0-rc.2. Local tests cover window aggregation, resets, thresholds and simulated gateway responses. Live account data was not used for these tests.

## Merge Danger

**Door:** Two-way. Remove the new YAML file to revert.

**Blast Radius:** Catalog. No generated README or other listing changes.
