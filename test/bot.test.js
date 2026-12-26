// The Telegram bot against live prices, with updates shaped like Telegram's. Sends nothing to Telegram.
import test from 'node:test'
import assert from 'node:assert/strict'
import handler, { answer } from '../api/telegram.js'
import { createIdentity } from '../src/stealth.js'
import { readPayLink, walletLink, routeOf, payLink } from '../src/links.js'
process.env.TELEGRAM_WEBHOOK_SECRET = 'test-secret'
const post = async (text, { secret = 'test-secret', type = 'private', method = 'POST' } = {}) => { const o = { headers: {}, setHeader(k, v) { this.headers[k] = v }, end(b) { this.body = JSON.parse(b) } }; await handler({ method, headers: { 'x-telegram-bot-api-secret-token': secret }, body: { update_id: 1, message: { message_id: 5, chat: { id: 42, type }, from: { id: 1 }, text } } }, o); return o }
const me = createIdentity()
test('only Telegram gets an answer', async () => {
  assert.equal((await post('/help', { secret: 'wrong' })).statusCode, 401); assert.equal((await post('/help', { method: 'GET' })).statusCode, 405)
  delete process.env.TELEGRAM_WEBHOOK_SECRET; assert.equal((await post('/help', { secret: '' })).statusCode, 503); process.env.TELEGRAM_WEBHOOK_SECRET = 'test-secret'
  const r = await post('/help'); assert.equal(r.body.method, 'sendMessage'); assert.equal(r.body.chat_id, 42)
})
test('it stays quiet in groups unless it is called', async () => { assert.equal((await post('hello all', { type: 'group' })).body.method, undefined); assert.equal((await post('/help@zpon_bot', { type: 'group' })).body.reply_parameters.message_id, 5) })
test('buy gives a live quote and a link that fills the ticket', async () => {
  const r = await answer('/buy NVDA 0.01', true); console.log(r.text); assert.match(r.text, /You get about: [\d.]+ NVDA/); const u = new URL(r.keys[0][0].url); assert.equal(u.pathname, '/terminal'); assert.deepEqual(Object.fromEntries(u.searchParams), { t: 'NVDA', side: 'buy', amt: '0.01', pay: 'ETH' })
})
test('sell and price work too', async () => { const [s, p] = await Promise.all([answer('/sell nvda 0.5 usdg', true), answer('/price $PONS', true)]); console.log(s.text.split('\n').slice(0, 5).join(' | '), '||', p.text.split('\n')[0]); assert.match(s.text, /You get about: [\d.,]+ USDG/); assert.match(p.text, /PONS<\/b> {2}\$/) })
test('requests and splits make links the pay page accepts', async () => {
  const r = await answer(`/request 0.03 ${me.meta} Dinner <b>& wine`, true), L = readPayLink(new URL(r.keys[0][0].url).hash); assert.equal(L.to, me.meta); assert.equal(L.wei, 3n * 10n ** 16n); assert.equal(L.memo, 'Dinner <b>& wine'); assert.ok(!r.text.includes('<b>& wine'), 'markup is escaped')
  assert.equal(readPayLink(new URL((await answer(`/split 0.09 3 ${me.meta}`, true)).keys[0][0].url).hash).wei, 3n * 10n ** 16n)
})
test('mistakes get a useful answer', async () => { for (const [q, re] of [['/buy', /Which one/], ['/buy ZPONX 1', /do not know/], ['/buy NVDA', /amount/], ['/buy NVDA -1', /amount/], ['/buy NVDA 0', /above zero/], ['/buy ETH 1', /other than/], ['/request 0.1 0x12', /st:eth/], ['/split 1 1 x', /2 to 100/], ['/tx 0x1', /hash/], ['/nope', /help/], [me.spendKey, /private key/], ['/tx 0x' + '1'.repeat(64), /no such/]]) assert.match((await answer(q, true)).text, re, q) })
test('a finished transaction is confirmed from the chain', async () => {
  const rpc = async (method, params) => (await (await fetch((process.env.TEST_SITE || 'https://zpon.cash') + '/rpc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json()).result
  const { transactions } = await rpc('eth_getBlockByNumber', ['0x' + (Number(await rpc('eth_blockNumber', [])) - 50).toString(16), false]); if (!transactions.length) return
  assert.match((await answer('/tx ' + transactions.at(-1), true)).text, /<b>(Confirmed<\/b> in block \d+|Failed)/)
})
test('a pay link survives the trip through a wallet app', () => { const u = payLink('https://x.test/app', { to: me.meta, wei: 5n * 10n ** 15n, memo: 'private note' }), w = walletLink(u); assert.ok(!w.includes('note')); const q = new URL(w); assert.equal(q.pathname, '/dapp/x.test/app'); const L = readPayLink(routeOf(q.search)); assert.equal(L.to, me.meta); assert.equal(L.wei, 5n * 10n ** 15n); assert.equal(routeOf('?t=NVDA'), null); assert.equal(walletLink('https://x.test/terminal?t=NVDA'), 'https://link.metamask.io/dapp/x.test/terminal?t=NVDA') })
