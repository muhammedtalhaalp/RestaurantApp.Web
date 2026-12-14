// Sayfa betiğini tarayıcı olmadan yükler: jQuery yerine hiçbir şey yapmayan bir taklit verilir,
// betiğin üst düzeyde tanımladığı nesneler (CostCalc, RecipeImport…) geri döner.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../RestaurantApp.Web/Library/scripts');

export function loadScript(file, names) {
    const noop = new Proxy(function () {}, { get: () => noop, apply: () => noop });
    const ctx = { $: noop, jQuery: noop, window: {}, document: {}, localStorage: { getItem() { return null; } }, console };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8') + '\n;this.__out = {' + names.join(',') + '};', ctx);
    return ctx.__out;
}
