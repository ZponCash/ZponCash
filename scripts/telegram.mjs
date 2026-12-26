// Connects a bot made with @BotFather to this site. Run it yourself: npm run bot
// The token is typed here, goes to Telegram only, and is not saved anywhere.
import { randomBytes } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { COMMANDS } from '../api/telegram.js'
const SITE = process.env.SITE_URL || 'https://zpon.cash'
const hidden = (q) => new Promise((ok) => { const r = createInterface({ input: process.stdin, output: process.stdout, terminal: true }); process.stdout.write(q); r._writeToOutput = () => {}; r.question('', (a) => { r.close(); process.stdout.write('\n'); ok(a.trim()) }) })
const stop = (m) => { console.error('\n' + m); process.exit(1) }
const token = await hidden('Paste the bot token from @BotFather (it stays hidden), then press Return:\n')
if (!/^\d{6,}:[\w-]{30,}$/.test(token)) stop('That does not look like a bot token. Nothing was changed.')
const call = async (method, body = {}) => { let j; try { j = await (await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) })).json() } catch { stop(`Telegram could not be reached (${method}). Check the connection and run this again.`) } if (!j.ok) stop(`Telegram refused ${method}: ${j.description}`); return j.result }
const me = await call('getMe'); console.log(`Found @${me.username}.`)
const secret = randomBytes(32).toString('hex'), run = (args, input) => spawnSync('vercel', args, { input, stdio: [input ? 'pipe' : 'inherit', 'inherit', 'inherit'] }).status === 0
console.log('Saving a new webhook secret in Vercel…'); if (!run(['env', 'add', 'TELEGRAM_WEBHOOK_SECRET', 'production', '--force'], secret)) stop('Vercel did not save the secret. Run "vercel login" and try again.')
console.log('Deploying so the site picks it up…'); if (!run(['deploy', '--prod', '--yes'])) stop('The deploy failed, so the bot was not switched on.')
await call('setMyCommands', { commands: COMMANDS.map(([command, description]) => ({ command, description })) })
await call('setMyShortDescription', { short_description: 'Prices, quotes and private payment links on Robinhood Chain. You sign in your own wallet.' })
await call('setWebhook', { url: `${SITE}/api/telegram`, secret_token: secret, allowed_updates: ['message'], drop_pending_updates: true, max_connections: 20 })
const w = await call('getWebhookInfo'); console.log(`\n@${me.username} is on, answering at ${w.url}\nOpen https://t.me/${me.username} and send /price NVDA`)
