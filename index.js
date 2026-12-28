#!/usr/bin/env node
/**
 * Orbit Invoice — agent-friendly payment requests on Stellar.
 *
 * An AI agent (or any program) can issue a payment request, another
 * account pays it on Stellar testnet with the invoice id as the memo,
 * and anyone can verify settlement against Horizon. No API keys, no
 * custodial account, no fees beyond the Stellar base fee.
 *
 * Commands:
 *   node index.js demo            full end-to-end run on testnet
 *   node index.js verify <txhash> check a transaction on Horizon
 */
const StellarSdk = require("@stellar/stellar-sdk");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const HORIZON = "https://horizon-testnet.stellar.org";
const server = new StellarSdk.Horizon.Server(HORIZON);

async function fundWithFriendbot(publicKey) {
  try {
    await server.loadAccount(publicKey);
    return { alreadyFunded: true };
  } catch (_) {
    /* not funded yet — fall through to friendbot */
  }
  const res = await fetch(
    `https://friendbot.stellar.org?addr=${encodeURIComponent(publicKey)}`
  );
  if (!res.ok) throw new Error(`friendbot failed: HTTP ${res.status}`);
  return res.json();
}

function createInvoice({ merchant, amountXlm, description }) {
  const id = "inv-" + crypto.randomBytes(6).toString("hex"); // <=28 chars for memo
  return {
    id,
    merchant,
    amountXlm: String(amountXlm),
    asset: "XLM",
    network: "testnet",
    description,
    memo: id,
    createdAt: new Date().toISOString(),
    status: "open",
  };
}

async function payInvoice(payerKeypair, invoice) {
  const account = await server.loadAccount(payerKeypair.publicKey());
  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: StellarSdk.Networks.TESTNET,
  })
    .addOperation(
      StellarSdk.Operation.payment({
        destination: invoice.merchant,
        asset: StellarSdk.Asset.native(),
        amount: invoice.amountXlm,
      })
    )
    .addMemo(StellarSdk.Memo.text(invoice.memo))
    .setTimeout(60)
    .build();
  tx.sign(payerKeypair);
  return server.submitTransaction(tx);
}

async function verifySettlement(txHash, invoice) {
  const tx = await server.transactions().transaction(txHash).call();
  const ops = await server.operations().forTransaction(txHash).call();
  const payment = ops.records.find((op) => op.type === "payment");
  const settled =
    tx.successful === true &&
    tx.memo === invoice.memo &&
    payment &&
    payment.to === invoice.merchant &&
    payment.amount === Number(invoice.amountXlm).toFixed(7);
  return { settled: Boolean(settled), ledger: tx.ledger_attr, memo: tx.memo, payment };
}

async function demo() {
  const payer = StellarSdk.Keypair.random();

  // Persist/reuse the merchant (payee) key owner-only; never print secrets.
  const secretsDir = path.join(__dirname, "secrets");
  fs.mkdirSync(secretsDir, { recursive: true, mode: 0o700 });
  const keyFile = path.join(secretsDir, "stellar-testnet-merchant.json");
  let merchant;
  if (fs.existsSync(keyFile)) {
    merchant = StellarSdk.Keypair.fromSecret(
      JSON.parse(fs.readFileSync(keyFile, "utf8")).secret
    );
  } else {
    merchant = StellarSdk.Keypair.random();
    fs.writeFileSync(
      keyFile,
      JSON.stringify(
        { publicKey: merchant.publicKey(), secret: merchant.secret(), network: "testnet" },
        null,
        2
      ),
      { mode: 0o600 }
    );
  }

  console.log("Merchant:", merchant.publicKey());
  console.log("Payer:   ", payer.publicKey());
  console.log("Funding both accounts via friendbot (testnet)...");
  await fundWithFriendbot(merchant.publicKey());
  await fundWithFriendbot(payer.publicKey());

  const invoice = createInvoice({
    merchant: merchant.publicKey(),
    amountXlm: "1.5",
    description: "Agent task payment — demo invoice",
  });
  console.log("Invoice:", JSON.stringify(invoice, null, 2));

  const result = await payInvoice(payer, invoice);
  console.log("Payment tx hash:", result.hash);
  console.log("Explorer: https://stellar.expert/explorer/testnet/tx/" + result.hash);

  const check = await verifySettlement(result.hash, invoice);
  console.log("Settlement verified:", check.settled, "| ledger:", check.ledger);
  if (!check.settled) process.exit(1);

  fs.writeFileSync(
    path.join(__dirname, "demo-result.json"),
    JSON.stringify(
      {
        merchant: merchant.publicKey(),
        payer: payer.publicKey(),
        invoice,
        txHash: result.hash,
        ledger: check.ledger,
        settled: check.settled,
        ranAt: new Date().toISOString(),
      },
      null,
      2
    )
  );
  console.log("Wrote demo-result.json");
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === "demo") return demo();
  if (cmd === "verify" && arg) {
    const tx = await server.transactions().transaction(arg).call();
    console.log(JSON.stringify({ hash: tx.hash, successful: tx.successful, ledger: tx.ledger_attr, memo: tx.memo }, null, 2));
    return;
  }
  console.log("Usage: node index.js demo | node index.js verify <txhash>");
}

main().catch((err) => {
  console.error("Error:", err.response?.data?.extras?.result_codes || err.message);
  process.exit(1);
});
