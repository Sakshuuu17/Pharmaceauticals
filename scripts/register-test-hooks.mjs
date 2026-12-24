import { registerHooks } from 'node:module';
import { statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'server-only') {
      return {
        shortCircuit: true,
        url: 'data:text/javascript,export default {};',
      };
    }

    if (specifier === 'next/server') {
      return nextResolve('next/server.js', context);
    }

    if (specifier === 'next/headers') {
      return nextResolve('next/headers.js', context);
    }

    let candidatePath = null;
    if (specifier.startsWith('@/')) {
      candidatePath = resolve(rootDir, 'src', specifier.slice(2));
    } else if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      context.parentURL?.startsWith('file://')
    ) {
      const parentDir = dirname(fileURLToPath(context.parentURL));
      candidatePath = resolve(parentDir, specifier);
    }

    if (candidatePath) {
      for (const ext of ['', '.ts', '.tsx', '.mjs', '.js']) {
        const full = `${candidatePath}${ext}`;
        try {
          if (statSync(full).isFile()) {
            return {
              shortCircuit: true,
              url: pathToFileURL(full).href,
            };
          }
        } catch {
          // ignore missing file
        }
      }
    }

    return nextResolve(specifier, context);
  },
});
