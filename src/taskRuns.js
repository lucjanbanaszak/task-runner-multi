"use strict";
const vscode = require("vscode");

function sortedDefinition(value) {
    if (Array.isArray(value)) return value.map(sortedDefinition);
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, sortedDefinition(value[key])]));
}

function taskKey(task) {
    const scope = task.scope && task.scope.uri ? task.scope.uri.toString() : task.scope;
    return JSON.stringify([scope, task.source, task.name, sortedDefinition(task.definition)]);
}

function processHasExited(pid) {
    try {
        process.kill(pid, 0);
        return false;
    } catch (error) {
        return error.code === "ESRCH";
    }
}

class TaskRuns {
    constructor(context, onChange) {
        this.onChange = onChange;
        this.active = new Set();
        this.lastTerminal = new Map();
        this.terminalOwner = new WeakMap();
        this.stopping = new Set();
        this.poll = undefined;

        context.subscriptions.push(
            vscode.tasks.onDidStartTask(({ execution }) => {
                const run = this.add(execution);
                if (this.stopping.has(run.key)) this.stopPending(run);
                this.changed();
            }),
            vscode.tasks.onDidStartTaskProcess(({ execution, processId }) => {
                const key = taskKey(execution.task);
                const run = this.get(execution.task).find(entry => entry.pid === undefined && !entry.terminal)
                    || this.add(execution);
                run.pid = processId > 0 ? processId : undefined;
                if (run.pid !== undefined) this.matchTerminals(run);
                if (this.stopping.has(key)) this.stopPending(run);
                this.changed();
            }),
            vscode.tasks.onDidEndTaskProcess(() => this.reconcile()),
            vscode.tasks.onDidEndTask(({ execution }) => {
                // VS Code can reuse one TaskExecution for multiple processes. The
                // event alone does not identify which of those processes ended.
                const run = this.get(execution.task).find(entry => entry.execution === execution && entry.pid === undefined);
                if (run && (run.pid === undefined || processHasExited(run.pid))) this.active.delete(run);
                this.reconcile();
                this.changed();
            }),
            vscode.window.onDidOpenTerminal(terminal => {
                for (const run of this.active) this.matchTerminals(run, [terminal]);
                this.onChange();
            }),
            vscode.window.onDidCloseTerminal(terminal => {
                const run = this.terminalOwner.get(terminal);
                if (run) this.active.delete(run);
                for (const [key, previous] of this.lastTerminal) {
                    if (previous === terminal) this.lastTerminal.delete(key);
                }
                this.changed();
            }),
            { dispose: () => clearInterval(this.poll) },
        );
        for (const execution of vscode.tasks.taskExecutions) this.add(execution);
        this.changed();
    }

    add(execution) {
        const run = { key: taskKey(execution.task), execution, examined: new WeakMap() };
        this.active.add(run);
        return run;
    }

    get(task) {
        const key = taskKey(task);
        return [...this.active].filter(run => run.key === key);
    }

    terminal(task) {
        const key = taskKey(task);
        const terminals = [...this.get(task)].reverse().map(run => run.terminal);
        terminals.push(this.lastTerminal.get(key));
        return terminals.find(terminal => terminal && vscode.window.terminals.includes(terminal)
            && this.terminalOwner.get(terminal)?.key === key);
    }

    matchTerminals(run, terminals = vscode.window.terminals) {
        if (run.pid === undefined || run.terminal || !this.active.has(run)) return;
        for (const terminal of terminals) {
            // VS Code can attach a new PID promise to a reused terminal.
            const processId = terminal.processId;
            if (run.examined.get(terminal) === processId) continue;
            run.examined.set(terminal, processId);
            Promise.resolve(processId).then(pid => {
                if (pid !== run.pid || !this.active.has(run) || run.terminal
                    || !vscode.window.terminals.includes(terminal)) return;
                const previous = this.terminalOwner.get(terminal);
                if (previous && previous !== run) this.active.delete(previous);
                this.terminalOwner.set(terminal, run);
                run.terminal = terminal;
                this.lastTerminal.set(run.key, terminal);
                if (this.stopping.has(run.key)) this.stopPending(run);
                this.changed();
            }, () => {});
        }
    }

    reconcile() {
        let changed = false;
        for (const run of this.active) {
            // Signal 0 only queries existence. Termination is handled by VS Code.
            if (run.pid !== undefined && processHasExited(run.pid)) {
                this.active.delete(run);
                changed = true;
            } else {
                this.matchTerminals(run);
            }
        }
        if (changed) this.changed();
    }

    changed() {
        const hasProcesses = [...this.active].some(run => run.pid !== undefined);
        if (hasProcesses && !this.poll) this.poll = setInterval(() => this.reconcile(), 500);
        if (!hasProcesses && this.poll) {
            clearInterval(this.poll);
            this.poll = undefined;
        }
        this.onChange();
    }

    async start(task) {
        if (this.stopping.has(taskKey(task))) return;
        await vscode.tasks.executeTask(task);
    }

    stopPending(run) {
        const terminal = run.terminal;
        if (terminal && this.terminalOwner.get(terminal) === run && vscode.window.terminals.includes(terminal)) {
            if (!run.stopRequested && !processHasExited(run.pid)) {
                run.stopRequested = true;
                terminal.dispose();
            }
            return;
        }
        // A single native execution can be stopped before its terminal is known.
        // With a shared handle, wait for the specific terminal to be identified.
        const siblings = this.get(run.execution.task).filter(entry => entry.execution === run.execution);
        if (siblings.length === 1 && !run.nativeStopRequested && !run.stopRequested) {
            run.nativeStopRequested = true;
            run.execution.terminate();
        }
    }

    async stop(task) {
        const key = taskKey(task);
        if (this.stopping.has(key)) return;
        this.stopping.add(key);
        try {
            const deadline = Date.now() + 5000;
            do {
                this.reconcile();
                const active = this.get(task);
                if (!active.length) return;
                for (const run of active) this.stopPending(run);
                await new Promise(resolve => setTimeout(resolve, 50));
            } while (Date.now() < deadline);
            if (this.get(task).length) throw new Error("Nie udało się potwierdzić zatrzymania wszystkich instancji.");
        } finally {
            this.stopping.delete(key);
            for (const run of this.get(task)) {
                run.stopRequested = false;
                run.nativeStopRequested = false;
            }
        }
    }
}

exports.TaskRuns = TaskRuns;
