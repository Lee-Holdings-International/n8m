import vm from 'vm';
import { theme } from './theme.js';

/**
 * Sandboxed Execution Environment for Dynamic Tools
 * Allows agents to write and run temporary analysis scripts.
 */
export class Sandbox {
    /**
     * Run a snippet of JavaScript code safely
     * @param code The code to execute
     * @param context External variables to expose to the script
     * @returns The result of the execution
     */
    static run(code: string, context: Record<string, any> = {}): any {
        // Block prototype-chain escape patterns — covers dot-notation, bracket-notation,
        // and string-concatenation attempts (e.g. "con"+"structor").
        // "structor" is a reliable tell: no legitimate script needs this substring.
        // Any reference to 'constructor', '__proto__', or split-string bypass is forbidden.
        const dangerous = /constructor|__proto__|prototype\s*[.[[]|structor/;
        if (dangerous.test(code)) {
            throw new Error('Sandbox: forbidden pattern detected (prototype chain access)');
        }

        const sandbox = Object.assign(Object.create(null), {
            console: {
                log: (...args: any[]) => console.log(theme.muted('[Sandbox]'), ...args),
                error: (...args: any[]) => console.error(theme.error('[Sandbox Error]'), ...args)
            },
            // Explicitly shadow host globals that could be used for escapes
            process: undefined,
            require: undefined,
            global: undefined,
            globalThis: undefined,
            Buffer: undefined,
            Function: undefined,
            eval: undefined,
            // Standard safe globals the sandbox is allowed to use
            Math,
            JSON,
            Array,
            Object,
            String,
            Number,
            Boolean,
            Date,
            RegExp,
            Error,
            parseInt,
            parseFloat,
            isNaN,
            isFinite,
            ...context
        });

        const script = new vm.Script(code);
        const vmContext = vm.createContext(sandbox);

        try {
            console.log(theme.agent(`Running Dynamic Tool Script (${code.length} bytes)...`));
            const result = script.runInContext(vmContext, { timeout: 5000 }); // 5s timeout
            return result;
        } catch (error) {
            console.error(theme.error(`Sandbox Execution Failed: ${(error as Error).message}`));
            throw error;
        }
    }
}
