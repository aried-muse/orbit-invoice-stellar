# Orbit Invoice — agent-friendly payment requests on Stellar

Built for **Stellar Hacks: Full Orbit** (DoraHacks). An AI agent or any
program issues a payment request; a payer settles it on Stellar with the
invoice id as the transaction memo; anyone can verify settlement against
Horizon. No API keys, no custodial account, nothing but the Stellar base fee.

## What it does

1. Creates/reuses a merchant (payee) Stellar account, key stored locally
   owner-only under `secrets/` (git-ignored, never committed).
2. Funds testnet accounts via friendbot.
3. Issues an invoice: `{ id, merchant, amountXlm, memo, description }`.
4. Payer submits a native XLM payment with the invoice id as memo.
5. Verifies settlement from Horizon: tx successful, memo matches, payment
   destination and amount match the invoice.

## How to run

```bash
npm install
node index.js demo                 # full end-to-end run on Stellar testnet
node index.js verify <txhash>      # check any transaction on Horizon testnet
```

## Verified on Stellar testnet

- Merchant: `GDAOHP2RSYA57MYROJHZUJQIB6JASVUOJ7OVECLHP7QCJ3MPHRAFEM47`
- Payment tx: `75101e109acab8d2acf32bcf9c00425b049cf500f8b094c2ccec5c33e4038a40`
  (ledger 6489988, memo `inv-f5e7dbf7d620`, 1.5 XLM, settlement verified)
- Explorer: https://stellar.expert/explorer/testnet/tx/75101e109acab8d2acf32bcf9c00425b049cf500f8b094c2ccec5c33e4038a40
- Earlier run: `b0a63488f54454862cc2cb9a92a47b18843f1746fc4da0e8be4753f2b350a005`
- Machine-readable record: `demo-result.json`

## Honest scope

Testnet only; native XLM only; invoice store is in-memory/JSON (no server,
no database); mainnet use would need a funded account and is out of scope
for this hackathon build. Demo video: none (optional per rules).

## License

MIT
