/* Slozi plugin do jednoho souboru obsidian-plugin/bundle/main.js, ktery Obsidian umi nacist.
   Spusteni: node obsidian-plugin/build.js */
const fs = require('fs');
const path = require('path');
const dir = __dirname;
const mods = ['parse.js', 'review-sync.js', 'review-sync-plugin.js', 'main.js'];
const body = mods.map((m) => "  __mods['./" + m + "'] = function (module, exports, require) {\n" + fs.readFileSync(path.join(dir, m), 'utf8') + "\n  };").join('\n');
const out = "(function () {\n  var __mods = {}, __cache = {};\n" + body + "\n" +
  "  function __req(name) {\n    if (!__mods[name]) return require(name);\n" +
  "    if (!__cache[name]) { var m = { exports: {} }; __cache[name] = m; __mods[name](m, m.exports, __req); }\n" +
  "    return __cache[name].exports;\n  }\n  module.exports = __req('./main.js');\n})();\n";
fs.mkdirSync(path.join(dir, 'bundle'), { recursive: true });
fs.writeFileSync(path.join(dir, 'bundle', 'main.js'), out.replace(/\u2014/g, '-'));
fs.copyFileSync(path.join(dir, 'manifest.json'), path.join(dir, 'bundle', 'manifest.json'));
console.log('obsidian-plugin/bundle/main.js');
