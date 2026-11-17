/**
 * Set an account's plan:  npm run set-plan -- <wallet address | account id> <free|pro|elite>
 *
 * With the backend running it calls POST /api/admin/plan (needs ADMIN_TOKEN in .env).
 * With the backend stopped it edits the data file directly.
 * The wallet must have logged in to the dashboard once so the account exists.
 */
import 'dotenv/config';
import fs from 'node:fs';
import type { Plan, UserAccount } from '../shared/types.js';
import { PLANS } from '../shared/types.js';

const [account, plan] = process.argv.slice(2);
if (!account || !PLANS.includes(plan as Plan)) {
  console.error(`Usage: npm run set-plan -- <wallet address | account id> <${PLANS.join('|')}>`);
  process.exit(1);
}
const port = Number(process.env.PORT || 8787);
const token = process.env.ADMIN_TOKEN?.trim() ?? '';
const dataFile = process.env.DATA_FILE?.trim() || 'data/db.json';

async function viaApi(): Promise<boolean> {
  try {
    const res = await fetch(`http://localhost:${port}/api/admin/plan`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ account, plan }),
      signal: AbortSignal.timeout(5_000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; plan?: string; error?: string };
    if (!res.ok) {
      console.error(`✗ ${body.error ?? `HTTP ${res.status}`}`);
      process.exit(1);
    }
    console.log(`✓ ${body.id} is now on ${body.plan}`);
    return true;
  } catch {
    return false; // backend not running
  }
}

function viaFile(): void {
  const db = JSON.parse(fs.readFileSync(dataFile, 'utf8')) as { users?: Record<string, UserAccount> };
  const key = account.toLowerCase();
  const user = Object.values(db.users ?? {}).find((u) => u.id.toLowerCase() === key || u.address.toLowerCase() === key);
  if (!user) {
    console.error(`✗ No account for "${account}". Log in with that wallet on the dashboard once, then try again.`);
    process.exit(1);
  }
  user.plan = plan as Plan;
  fs.writeFileSync(dataFile, JSON.stringify(db, null, 2));
  console.log(`✓ ${user.id} is now on ${plan} (data file updated; backend was not running)`);
}

if (!(await viaApi())) viaFile();
