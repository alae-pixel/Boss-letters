'use strict';
/* Quick sanity check of missions.json and data.json before the event: npm run check */
const fs = require('fs');
const path = require('path');
const Core = require('../public/js/core.js');
const root = path.join(__dirname, '..');

try {
  const missions = Core.validateMissions(JSON.parse(fs.readFileSync(path.join(root, 'missions.json'), 'utf8')));
  console.log('✔ missions.json: ' + missions.length + ' missions');
} catch (e) {
  console.error('✘ missions.json: ' + e.message);
  process.exitCode = 1;
}

const dataFile = path.join(root, 'data.json');
if (!fs.existsSync(dataFile)) console.log('• data.json not found (it will be created on start)');
else {
  try {
    const s = Core.normalizeState(JSON.parse(fs.readFileSync(dataFile, 'utf8')));
    if (!s) throw new Error('unexpected structure');
    console.log('✔ data.json: ' + s.visitors.length + ' visitor(s)');
  } catch (e) {
    console.error('✘ data.json is unreadable (' + e.message + '). The server will back it up and start clean.');
  }
}
