'use strict';
/*
 * Prints a QR code for the visitor page so phones on the same Wi-Fi can join.
 *   npm run qr                 -> detects this laptop's local IP, port 3000
 *   npm run qr -- 192.168.1.20 -> force an IP
 *   npm run qr -- 192.168.1.20 8080
 * Works offline once `npm install` has been run.
 */
const os = require('os');
const qrcode = require('qrcode-terminal');

function localIPv4() {
  const found = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const i of list || []) {
      if (i.family === 'IPv4' && !i.internal) found.push({ name, address: i.address });
    }
  }
  // Prefer typical home/office Wi-Fi ranges.
  found.sort((a, b) => score(b.address) - score(a.address));
  return found;
}
function score(ip) {
  if (ip.startsWith('192.168.')) return 3;
  if (ip.startsWith('10.')) return 2;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return 1;
  return 0;
}

const all = localIPv4();
const ip = process.argv[2] || (all[0] && all[0].address);
const port = process.argv[3] || process.env.PORT || 3000;

if (!ip) {
  console.error('No local network address found. Connect this laptop to the Wi-Fi first, or pass the IP: npm run qr -- 192.168.1.20');
  process.exit(1);
}

const url = 'http://' + ip + ':' + port;
console.log('\n🐾  Scan to get your secret letter:\n');
qrcode.generate(url, { small: true });
console.log('\n    ' + url);
console.log('    Admin desk: ' + url + '/admin\n');
if (all.length > 1 && !process.argv[2]) {
  console.log('    Other addresses on this laptop: ' + all.slice(1).map((a) => a.address + ' (' + a.name + ')').join(', '));
  console.log('    If phones cannot connect, try one of them: npm run qr -- <IP>\n');
}
