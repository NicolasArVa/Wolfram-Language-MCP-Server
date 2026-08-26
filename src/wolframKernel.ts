import {spawn, ChildProcessWithoutNullStreams } from "node:child_process";
import { randomUUID } from "node:crypto";

let kernel: ChildProcessWithoutNullStreams | null = null;
let outputBuffer = "";

// Serializes access to the kernel: only one evaluation is ever
// "in flight" at a time. Everything else waits its turn in the queue.
type PendingRequest = {
    sentinel: string;
    resolve: (value: string) => void;
    reject: (err: Error) => void;
    timeoutMs: number;
};
let current: PendingRequest | null = null;
const queue: Array<{ code: string; resolve: (v: string) => void; reject: (e: Error) => void, timeoutMs: number }> = [];

const DEFAULT_TIMEOUT_MS = 30_000;

export function startKernel(): void {
    kernel = spawn("wolframscript", []);

    kernel.stdout.on("data", (chunk: Buffer) => {
        outputBuffer += chunk.toString();

        if (outputBuffer.includes("Verification code:")) {
            console.log("Authentication prompt detected — sending Enter");
            kernel?.stdin.write("\n");
        }

        checkForCompleteAnswer();
    });

    kernel.stderr.on("data", (chunk: Buffer) => {
        process.stderr.write("STDERR: " + chunk.toString());
    });

    kernel.on("exit", (code) => {
        console.error(`Kernel exited unexpectedly with code ${code}`);
        kernel = null;
        // Fail whatever was in flight / queued rather than hanging forever
        if (current) {
            current.reject(new Error("Kernel exited mid-evaluation"));
            current = null;
        }
        while (queue.length) {
            queue.shift()!.reject(new Error("Kernel exited before evaluation ran"));
        }
    });
}

function checkForCompleteAnswer(): void {
    if (!current) return; // nothing is waiting right now, ignore stray output

    const sentinelIndex = outputBuffer.indexOf(current.sentinel);
    if (sentinelIndex === -1) return; // sentinel hasn't fully arrived yet

    // Everything before the sentinel line is the real output/result.
    const answer = outputBuffer.slice(0, sentinelIndex).trim();
    outputBuffer = outputBuffer.slice(sentinelIndex + current.sentinel.length);

    const finished = current;
    current = null;
    finished.resolve(answer);
 
    processQueue();
}

function processQueue(): void {
    if (current || queue.length === 0 || !kernel) return;
 
    const next = queue.shift()!;
    const sentinel = `__EVAL_DONE_${randomUUID()}__`;
 
    current = { sentinel: sentinel, resolve: next.resolve, reject: next.reject, timeoutMs: next.timeoutMs };
 
    // Wrap the code so the sentinel is guaranteed to print, on its own line,
    // right after the real result -- regardless of whether the user's code
    // ends with ";" or produces no visible Out[] at all.
    const wrapped =
        `Module[{result = (${next.code})}, ` +
        `WriteString["stdout", ToString[result, InputForm]]; ` +
        `WriteString["stdout", "\\n${sentinel}\\n"]];\n`;
    
    kernel!.stdin.write(wrapped);
 
    // Safety timeout so a stuck/failed evaluation doesn't wedge the queue forever
    const timer = setTimeout(() => {
        if (current && current.sentinel === sentinel) {
            current.reject(new Error(`Evaluation timed out after ${current.timeoutMs}ms`));      
            current = null;
            outputBuffer = ""; // discard whatever partial junk accumulated
            processQueue();
        }
    }, current.timeoutMs);

    // Clear the timer once this specific request resolves/rejects.
    const wrap = (fn: (v: any) => void) => (v: any) => {
        clearTimeout(timer);
        fn(v);
    };
    
    current.resolve = wrap(current.resolve);
    current.reject = wrap(current.reject);
}

export function executeWolframCode(code: string, timeoutMs: number = DEFAULT_TIMEOUT_MS): Promise<string> {
    return new Promise<string>((resolve, reject) => {
        if (!kernel) {
            reject(new Error("Kernel not initialized"));
            return;
        }
        queue.push({ code, resolve, reject, timeoutMs });
        processQueue();
    });
}

export function toPascalCase(str: string) {
    return str
        .trim()
        .split(/[\s_.-]+/)
        .filter(Boolean)
        .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join("");
}

// This function sould load all functions and utilities needed for the kernel session
export async function loadUtilityTools(): Promise<void> {
    const start = Date.now()
    console.log("Loading Utilities...")
    // this function is designed to format the contents of $DynamicEntailmentRules as a simple asssociation
    const code = `
        quickStats[data_List] := Association[
            "Mean" -> Mean[data],
            "Median" -> Median[data],
            "StdDev" -> StandardDeviation[data],
            "Min" -> Min[data],
            "Max" -> Max[data]
        ];
        Null
    `;
    await executeWolframCode(code, 60_000);

    /*
    * If more utilities are needed add in the form of:
    ?   // comment of the utility function and usage:
    ?   const code = `the code defining the utilitie goes here` 
    ?   await executeWolframCode(code);
    */
   console.log(`Utilities loaded in ${Date.now() - start}ms`);
}
