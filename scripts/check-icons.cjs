const fs = require('node:fs');
const path = require('node:path');
const map = require('@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json');
let errors = 0;
function check(directory) {
  for (const item of fs.readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, item.name);
    if (item.isDirectory()) check(filename);
    else if (filename.endsWith('.tsx')) {
      const text = fs.readFileSync(filename, 'utf8');
      for (const match of text.matchAll(/(?:icon=|icon:\s*|icon\s*=\s*)['"]([^'"]+)/g)) {
        if (!map[match[1]]) {
          errors++;
          console.error(filename + ': unknown icon ' + match[1]);
        }
      }
    }
  }
}
check(path.resolve(__dirname, '../src'));
if (errors) process.exitCode = 1;
else console.log('Material icon names are valid.');
