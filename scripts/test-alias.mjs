// Lets `node --test` load app modules: "@/x" is src/x, and imports may leave out ".ts".
import {existsSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {resolve as join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const src = join(process.cwd(), 'src');
registerHooks({
    resolve(specifier, context, next) {
        const base = specifier.startsWith('@/') ? join(src, specifier.slice(2))
            : specifier.startsWith('.') && context.parentURL?.startsWith('file:')
                ? fileURLToPath(new URL(specifier, context.parentURL)) : null;
        if (base && !existsSync(base) && existsSync(`${base}.ts`)) {
            return next(pathToFileURL(`${base}.ts`).href, context);
        }
        return next(specifier, context);
    },
});
