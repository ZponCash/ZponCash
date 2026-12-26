<p align="center"><img src="public/icon.svg" width="96" alt="zpon.cash logo"></p>
<h1 align="center">zpon.cash</h1>
<p align="center">Private payments, a stock token terminal and a Telegram bot on Robinhood Chain.</p>
<p align="center"><a href="https://zpon.cash">Website</a> · <a href="https://zpon.cash/app">App</a> · <a href="https://zpon.cash/terminal">Terminal</a> · <a href="https://t.me/zpon_cash_bot">Telegram bot</a> · <a href="https://x.com/zponcash">X</a></p>

![The zpon.cash homepage](docs/home.jpg)

On a public chain, one address is your whole history. zpon.cash gives every payment its own address, so the chain does not record who was paid. The idea comes from Zcash. The method is [ERC-5564](https://eips.ethereum.org/EIPS/eip-5564) stealth addresses, on Robinhood Chain (id 4663).

**$ZPON contract, on Robinhood Chain:**

```
0x2310923C6D4a4e688D18210C81455992B32C3288
```

[Pons](https://ponsfamily.com/launchpad/0x2310923c6d4a4e688d18210c81455992b32c3288) · [Chart](https://zpon.cash/terminal?t=0x2310923C6D4a4e688D18210C81455992B32C3288) · [Explorer](https://robinhoodchain.blockscout.com/token/0x2310923C6D4a4e688D18210C81455992B32C3288)

This is the only official contract. Any other token with this name is somebody else's.

## What it does

| | |
| --- | --- |
| **Split a bill** | One link for everyone who owes you |
| **Invoice a client** | A bill with a private pay link |
| **Pay a team** | Many people in one transaction, each at a new address |
| **Take donations** | One public link, separate addresses |
| **Show your accountant** | A report made with your viewing key, which cannot spend |
| **Launch a token** | Through the Pons Launch API |
| **Trade** | Stock tokens, crypto and Pons tokens, with two swap services compared |
| **Telegram bot** | Prices, quotes and pay links. You sign in your own wallet |

## What is hidden, and what is not

| Anyone can see | Not recorded |
| --- | --- |
| The sender | Who the receiver is |
| The amount | The receiver's main wallet and balance |
| The time | That two payments went to the same person |

Moving money from a one-time address to a wallet known as yours links the two again. Zcash can also hide the sender and the amount; this cannot. Terminal swaps are ordinary public transactions.

**The code has not been audited.** Start with small amounts.

## How a payment works

1. The receiver makes two keys in the browser, one to view and one to spend, and shares a public address starting with `st:eth:0x`.
2. The sender's browser combines it with a random key and gets an address nobody has used before.
3. One transaction sends the money there and posts a notice to the ERC-5564 Announcer.
4. The receiver scans the notices with the viewing key, finds the payment and signs a withdrawal in the tab.

Keys are made in your browser, and no server receives them. If you lose the key file, nobody can recover the money.

## Run it

Use Node.js 22.13 or newer.

```bash
npm install
```

```bash
npm run dev
```

```bash
npm test
```

The site opens at `http://localhost:5199`. The tests read live prices and chain state, and they send no transactions.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/stealth.js` | Keys, one-time addresses, payment building |
| `src/desk.js` | My address, Send, Scan, Launch |
| `src/withdraw.js` | Moving money out of a one-time address |
| `src/cases.js` | Split, Invoice, Team, Donate, Accountant and the pay page |
| `src/links.js` | Pay links. Everything after the `#` stays out of server requests |
| `src/terminal.js`, `src/trade.js` | The terminal, quotes and swap checks |
| `src/pons.js` | Pons Launch API and chain access with fallback |
| `src/cosmos.js` | The homepage scene, one WebGL shader |
| `src/phone.js` | The phone demo, a labelled simulation |
| `api/telegram.js` | The bot |

## Before a swap reaches your wallet

The page fetches a fresh quote, checks it against the minimum on screen, checks the contract it calls, approves only the exact amount and test-runs the call. Your wallet signs. No key or money passes through the site.

Stock tokens are debt securities issued by Robinhood Assets (Jersey) Limited and are closed to US persons and some other regions. The page asks the buyer to confirm they are eligible; it does not verify it.

## The Telegram bot

[@zpon_cash_bot](https://t.me/zpon_cash_bot) finds prices and builds links. It has no wallet and cannot move money, and nobody from zpon.cash will ask for a private key.

```
/price NVDA
/buy NVDA 0.01
/sell NVDA 0.5
/request 0.03 st:eth:0x… Dinner
/split 0.09 3 st:eth:0x… Dinner
/tx 0x…
```

To run your own, make a bot with @BotFather, link the project to Vercel, set `SITE_URL` to your address in the project and in your shell, then run `npm run bot`. The token is typed there and is not saved.

## Data

The asset list comes from the Pons Launch API, prices from DexScreener, candles from GeckoTerminal, and quotes from KyberSwap and LI.FI. Payments and new launches are read from the chain. `vercel.json` and `vite.config.js` pass these requests along because some services send no CORS headers and some internet providers block the public chain node.

Logos in `public/logos` belong to their companies. zpon.cash is not affiliated with Robinhood, Pons, Zcash or any company shown.

2026 ZPON Cash Ltd
