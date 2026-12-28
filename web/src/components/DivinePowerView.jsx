import React, { useEffect, useState } from "react";
import { api } from "../api";

export default function DivinePowerView({ activeGod, onRefreshDashboard, notify }) {
  const [ledgerData, setLedgerData] = useState({ account: null, transactions: [], gift_policy: {} });
  const [packages, setPackages] = useState([]);
  const [providerConfigured, setProviderConfigured] = useState(false);
  const [orders, setOrders] = useState([]);
  const [gods, setGods] = useState([]);
  const [recipientId, setRecipientId] = useState("");
  const [spendAmount, setSpendAmount] = useState(10);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [purchasingPkg, setPurchasingPkg] = useState(null);

  const loadData = async () => {
    try {
      const [led, lb, pkgRes, ordRes] = await Promise.all([
        api.getDpLedger(),
        api.getLeaderboard("angels"),
        api.getDpPackages().catch(() => ({ packages: [], provider_configured: false })),
        api.getDpOrders().catch(() => ({ orders: [] }))
      ]);
      setLedgerData(led);
      setPackages(pkgRes.packages || []);
      setProviderConfigured(Boolean(pkgRes.provider_configured));
      setOrders(ordRes.orders || []);
      const others = (lb.leaderboard || []).filter((g) => g.god_id !== activeGod.god_id);
      setGods(others);
      if (!recipientId && others.length > 0) setRecipientId(others[0].god_id);
    } catch (err) {
      notify(err.message);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const policy = ledgerData.gift_policy || {};
  const multiplier = Number(policy.multiplier ?? 10);
  const maxPerTx = Number(policy.max_per_tx ?? 100);
  const spendNum = Number(spendAmount || 0);

  const handleGift = async (e) => {
    e.preventDefault();
    if (!recipientId || spendNum <= 0) return;
    setSending(true);
    try {
      const idempotency_key = `gift-${activeGod.god_id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await api.sendGift10x({
        recipient_god_id: recipientId,
        spend_amount: spendNum,
        idempotency_key,
        note: note.trim() || undefined
      });
      setNote("");
      notify(res.message);
      await Promise.all([loadData(), onRefreshDashboard()]);
    } catch (err) {
      notify(err.message);
    } finally {
      setSending(false);
    }
  };

  const handlePurchaseDp = async (packageId) => {
    if (purchasingPkg) return;
    setPurchasingPkg(packageId);
    try {
      const res = await api.initiateDpPurchase({ package_id: packageId });
      if (res.checkout_url) {
        notify("Redirecting to verified payment checkout…");
        window.location.href = res.checkout_url;
        return;
      }
      // Never credit DP client-side without verified payment webhook!
      notify(res.message || "Order created as PENDING awaiting verified payment confirmation.");
      await loadData();
    } catch (err) {
      notify(err.message || "DP purchase failed.");
    } finally {
      setPurchasingPkg(null);
    }
  };

  return (
    <div>
      {/* Buy DP Section (Part 14 — Server-verified checkout only) */}
      <div className="card" style={{ marginBottom: "1rem", borderColor: "var(--gold)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
          <h3 style={{ margin: 0, color: "var(--gold)" }}>Buy Divine Power (DP) — PHP Packages</h3>
          <span className={`badge ${providerConfigured ? "badge-emerald" : "badge-rose"}`}>
            {providerConfigured ? "PayMongo Live Checkout" : "Provider Not Configured (PENDING Only)"}
          </span>
        </div>
        <p style={{ fontSize: "0.84rem", color: "var(--text-muted)", marginTop: "0.35rem" }}>
          DP is credited <strong>only</strong> after a signed server-side payment confirmation webhook. Orders stay <code>PENDING</code> until verified.
        </p>
        <div className="grid-3">
          {packages.map((pkg) => (
            <div key={pkg.package_id} className="card" style={{ background: "var(--bg-elevated)", marginBottom: 0 }}>
              <strong>{pkg.title || `${Number(pkg.dp_amount).toLocaleString()} DP`}</strong>
              <div style={{ color: "var(--gold)", fontWeight: 800, fontSize: "1.2rem", margin: "0.25rem 0" }}>
                ₱{Number(pkg.php_amount).toFixed(2)} PHP
              </div>
              <div style={{ fontSize: "0.74rem", color: "var(--text-muted)", marginBottom: "0.5rem" }}>{pkg.description}</div>
              <button
                className="btn btn-primary"
                disabled={purchasingPkg === pkg.package_id}
                onClick={() => handlePurchaseDp(pkg.package_id)}
              >
                {purchasingPkg === pkg.package_id ? "Creating Order…" : "Buy Package"}
              </button>
            </div>
          ))}
        </div>

        {orders.length > 0 && (
          <div style={{ marginTop: "1rem", borderTop: "1px solid var(--border-subtle)", paddingTop: "0.75rem" }}>
            <strong style={{ fontSize: "0.84rem" }}>Purchase History ({orders.length})</strong>
            <div style={{ maxHeight: 160, overflowY: "auto", marginTop: "0.35rem" }}>
              {orders.map((ord) => (
                <div key={ord.order_id} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", padding: "0.35rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
                  <span>{Number(ord.dp_amount).toLocaleString()} DP • ₱{Number(ord.php_amount).toFixed(2)} PHP ({ord.payment_provider})</span>
                  <span className={`badge ${ord.status === "COMPLETED" ? "badge-emerald" : ord.status === "PENDING" ? "badge-gold" : "badge-rose"}`}>{ord.status}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid-2">
        <form onSubmit={handleGift} className="card">
        <h3 style={{ marginTop: 0 }}>Confirmed 10:100 Divine Power Gifting</h3>
        <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
          For every <strong>10 DP</strong> you spend, the recipient receives <strong>100 DP</strong>. The 90 DP issuance is explicitly recorded on the immutable ledger.
        </p>

        <div style={{ marginBottom: "0.75rem" }}>
          <span className="badge badge-gold">Balance: {Number(ledgerData.account?.balance ?? activeGod.dp_balance).toFixed(2)} DP</span>{" "}
          <span className="badge">Daily Cap: {policy.daily_spend_cap ?? 500} DP</span>
        </div>

        <label className="label">Recipient God</label>
        <select className="select" value={recipientId} onChange={(e) => setRecipientId(e.target.value)} required>
          {gods.map((g) => (
            <option key={g.god_id} value={g.god_id}>{g.godname} ({Number(g.dp_balance).toFixed(0)} DP)</option>
          ))}
        </select>

        <label className="label">Your DP Spend (1 – {maxPerTx} DP)</label>
        <input className="input" type="number" min={1} max={maxPerTx} value={spendAmount} onChange={(e) => setSpendAmount(e.target.value)} required />

        <label className="label">Blessing Note (Optional)</label>
        <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="For your World chronicles..." />

        <div className="card" style={{ background: "var(--bg-elevated)", marginTop: "0.85rem", padding: "0.75rem" }}>
          <div>Your Debit: <strong style={{ color: "var(--rose)" }}>-{spendNum} DP</strong></div>
          <div>Recipient Credit ({multiplier}x): <strong style={{ color: "var(--emerald)" }}>+{spendNum * multiplier} DP</strong></div>
          <div>Newly Issued Value ({multiplier - 1}x): <strong style={{ color: "var(--gold)" }}>{spendNum * (multiplier - 1)} DP</strong></div>
        </div>

        <button className="btn btn-primary" type="submit" disabled={sending}>
          {sending ? "Channeling DP..." : "Send 10:100 Gift"}
        </button>
      </form>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Immutable Divine Power Ledger</h3>
        <div style={{ maxHeight: 480, overflowY: "auto" }}>
          {ledgerData.transactions.map((tx) => {
            const isSender = tx.sender_god_id === activeGod.god_id;
            const isRecipient = tx.recipient_god_id === activeGod.god_id;
            return (
              <div key={tx.tx_id} style={{ padding: "0.6rem 0", borderBottom: "1px solid var(--border-subtle)", fontSize: "0.84rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <strong>{tx.tx_type}</strong>
                  <span>
                    {isSender && Number(tx.sender_debit) > 0 && <span style={{ color: "var(--rose)" }}>-{tx.sender_debit} DP </span>}
                    {isRecipient && Number(tx.recipient_credit) > 0 && <span style={{ color: "var(--emerald)" }}>+{tx.recipient_credit} DP</span>}
                  </span>
                </div>
                <div style={{ color: "var(--text-muted)" }}>
                  {tx.note} • Newly issued: {tx.newly_issued_amount} DP
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
    </div>
  );
}
