// Short Approach: checks that Drive In 003 is untouched. Its branch still ends at eca8d35, and the 003
// single file (dist/index.html, built from bbdecd2) is byte-identical here and on that branch.
// Usage: node tests/check-003.mjs   (needs git and a fetch of the 003 branch)
import { execSync } from 'node:child_process';
const BR = 'claude/tangerine-drive-in-prototype-r9lcyp', HEAD003 = 'eca8d35a0b62fd888cce4764953cd9c828f32fa8';
const sh = (c) => execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
let ok = true;
const check = (n, c, d = '') => { ok &&= c; console.log(c ? 'PASS' : 'FAIL', n, d); };
sh(`git fetch -q origin ${BR}`);
const head = sh(`git rev-parse origin/${BR}`);
check('003 branch head is unchanged', head === HEAD003, head);
const theirs = sh(`git rev-parse origin/${BR}:tangerine/dist/index.html`), ours = sh('git hash-object dist/index.html');
check('003 single file is identical here', theirs === ours, `${ours.slice(0, 10)}`);
check('003 single file built from bbdecd2', /tangerine:source" content="bbdecd2"/.test(sh('head -c 400 dist/index.html')));
process.exit(ok ? 0 : 1);
