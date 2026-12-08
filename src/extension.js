"use strict";
const vscode = require("vscode");
const { TaskTreeDataProvider, TreeTask } = require("./taskProvider");

function activate(context) {
    const tree = new TaskTreeDataProvider(context);
    const runCommand = (action, handler) => async (task) => {
        try {
            await handler(task);
        } catch (error) {
            vscode.window.showErrorMessage(`Task Runner Multi: ${action}. ${error.message || error}`);
        }
    };
    context.subscriptions.push(
        vscode.window.registerTreeDataProvider("task-runner-multi", tree),
        vscode.commands.registerCommand("task-runner-multi.refresh", () => tree.refresh()),
        vscode.commands.registerCommand("task-runner-multi.start-task", runCommand("Nie udało się uruchomić zadania", task => {
            if (task) return tree.runs.start(task);
        })),
        vscode.commands.registerCommand("task-runner-multi.stop-task", runCommand("Nie udało się zatrzymać zadania", item => {
            if (item instanceof TreeTask) return tree.runs.stop(item.task);
        })),
        vscode.commands.registerCommand("task-runner-multi.show-task", item => {
            if (item instanceof TreeTask) tree.runs.terminal(item.task)?.show();
        }),
    );
    return tree;
}

exports.activate = activate;
