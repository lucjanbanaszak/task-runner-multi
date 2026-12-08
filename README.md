# Task Runner Multi

Task Runner Multi adds a view to VS Code Explorer for running multiple instances of the same task.

- Click a task name to start another instance. The row shows a count such as `[2]` while instances are active.
- Click **Stop** on the right to stop every running instance of the selected task. Tasks in other folders are separate.
- Hover over a task name to read its configured `detail`.

This independent fork of [Task Runner by Sana Ajani](https://github.com/sana-ajani/taskrunner-code) uses the extension ID `lucjanbanaszak.task-runner-multi`.

## Demo

![The Demo worker task starts twice, shows the [2] counter, and both instances end when Stop is clicked.](assets/task-runner-multi-demo.gif)

## Install

Requires VS Code 1.101 or later in the 1.x series. Open the Command Palette, run **Extensions: Install from VSIX…**, and select `task-runner-multi-1.0.2.vsix`.

## Run multiple instances

VS Code allows one instance per task by default. Add these fields to a task in your project's `.vscode/tasks.json` to allow three concurrent runs, each in a new terminal.

```json
"runOptions": {
  "instanceLimit": 3,
  "instancePolicy": "warn"
},
"presentation": {
  "panel": "new"
}
```

The extension uses VS Code's task runner. Instance tracking relies on process IDs and integrated terminals for `shell` and `process` tasks. VS Code may expose a single shared execution handle for parallel instances of tasks without a system process, which limits counting and stopping those instances.

## Configure the view

Settings use the `task-runner-multi.` prefix.

| Setting | Purpose |
| --- | --- |
| `source` | Select task sources, for example `Workspace,npm` or `*` for all sources. |
| `prefix` | Show only task names beginning with this prefix. |
| `separator` | Set the regular expression used to group tasks. An empty value disables name grouping. |
| `auto-expand-limit` | Set how many entries may appear on a level before its subgroups start collapsed. |

If you used the earlier `forbeslindesay-taskrunner.` settings, copy their values to the corresponding `task-runner-multi.` keys. Project task definitions and their instance limits use standard VS Code settings.

## Build from source

The extension is written in plain JavaScript with no runtime npm dependencies. Open this folder in VS Code and press **F5** to launch a development window, or build a VSIX with Node.js and the VS Code packaging tool.

```sh
npm test
npx @vscode/vsce package --no-dependencies --allow-missing-repository --no-rewrite-relative-links
```

`npm test` checks the JavaScript syntax. The package command writes the installer to the repository root.

## License

The `LICENSE` file contains the MIT license and original copyright notice. It is included in the repository and the VSIX.

OpenAI Codex assisted with development, testing, and documentation for this fork.
