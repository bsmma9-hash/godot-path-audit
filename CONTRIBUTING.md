# Contributing

Run node --test on Node 20 or later. Set GODOT_BIN to your Godot 4.8 console executable to include the native scanner test. Each test uses a temporary directory.

## Starter tasks

- Add a fixture for a quoted # in a filename followed by an inline comment. Ensure both scanners distinguish the two.
- Handle multiline preload calls in both implementations. Report the line containing preload.
- Test a Linux checkout with two assets differing only in case. Check the suggested spelling for a third capitalization.

For each change, add a failing example first, update both scanners where appropriate and document any new limitation. Use synthetic data. Describe what you tested in the pull request.
