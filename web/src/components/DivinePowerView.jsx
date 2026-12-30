import React, { useEffect, useState } from "react";
import { api } from "../api";
import StatusBadge from "./StatusBadge";
import {
  DP_PER_PESO_DEFAULT,
  PREMIUM_STORY_PESO,
  dpToPeso,
  formatDP,
  formatDPText,
  formatNumber,
  formatPeso
} from "../utils/format";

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
      const idempotency_key = `gift-${activeGod.god_id}-${crypto.randomUUID()}`;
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
      <div className="card" style={{ marginBottom: "16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
          <h3 style={{ margin: 0 }}>Buy Divine Power (DP) — Peso Packages</h3>
          <StatusBadge
            status={providerConfigured ? "PAID" : "PENDING"}
            labelOverride={providerConfigured ? "PayMongo Test Mode Checkout" : "Test Provider Not Configured"}
            actionOverride={providerConfigured ? "Ready" : "PENDING Only"}
          />
        </div>
        <p className="caption" style={{ marginTop: "0.5rem" }}>
          Rate: <strong>{formatNumber(DP_PER_PESO_DEFAULT * 100)} DP = {formatPeso(100)}</strong> ({formatNumber(DP_PER_PESO_DEFAULT)} DP = {formatPeso(1)}).
          Premium Story option: <strong>Pay {formatPeso(PREMIUM_STORY_PESO)} OR Use {formatDPText(PREMIUM_STORY_PESO * DP_PER_PESO_DEFAULT, { compact: false })}</strong>.
          DP is credited <strong>only</strong> after a signed server-side payment confirmation webhook.
        </p>
        <div className="grid-3">
          {packages.map((pkg) => (
            <div key={pkg.package_id} className="card" style={{ background: "var(--bg-elevated)", marginBottom: 0 }}>
              <strong className="tabular-nums">{pkg.title || formatDPText(pkg.dp_amount, { compact: false })}</strong>
              <div className="price-text" style={{ fontWeight: 800, fontSize: "1.2rem", margin: "0.25rem 0" }}>
                {formatPeso(pkg.php_amount)}
              </div>
              <div className="caption" style={{ marginBottom: "0.75rem" }}>{pkg.description}</div>
              <button
                className="btn btn-primary tap-target"
                style={{ width: "100%" }}
                disabled={purchasingPkg === pkg.package_id}
                onClick={() => handlePurchaseDp(pkg.package_id)}
              >
                {purchasingPkg === pkg.package_id
                  ? "Creating Order…"
                  : `Buy ${formatNumber(pkg.dp_amount)} DP for ${formatPeso(pkg.php_amount)}`}
              </button>
            </div>
          ))}
        </div>

        {orders.length > 0 && (
          <div style={{ marginTop: "1rem", borderTop: "1px solid var(--border-subtle)", paddingTop: "0.75rem" }}>
            <strong style={{ fontSize: "0.84rem" }} className="tabular-nums">Purchase History ({formatNumber(orders.length)})</strong>
            <div style={{ maxHeight: 220, overflowY: "auto", marginTop: "0.5rem" }}>
              {orders.map((ord) => (
                <div key={ord.order_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: "0.84rem", padding: "0.5rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
                  <span className="tabular-nums">{formatDPText(ord.dp_amount, { compact: false })} • {formatPeso(ord.php_amount)} ({ord.payment_provider})</span>
                  <StatusBadge status={ord.status} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid-2">
        <form onSubmit={handleGift} className="card">
        <h3 style={{ marginTop: 0 }}>Confirmed 10:100 Divine Power Gifting</h3>
        <p className="caption">
          For every <strong>{formatDPText(10)}</strong> you spend, the recipient receives <strong>{formatDPText(100)}</strong>. The {formatDPText(90)} issuance is explicitly recorded on the immutable ledger.
        </p>

        <div style={{ marginBottom: "0.75rem", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {(() => {
            const bal = formatDP(ledgerData.account?.balance ?? activeGod.dp_balance);
            return (
              <div className="dp-badge-wrap" title={`${bal.full} · ${formatNumber(DP_PER_PESO_DEFAULT * 100)} DP = ${formatPeso(100)}`}>
                <span className="dp-badge">{bal.text}</span>
                <span className="dp-value-hint">{formatPeso(dpToPeso(ledgerData.account?.balance ?? activeGod.dp_balance))} value</span>
              </div>
            );
          })()}
          <span className="badge tabular-nums">Daily Cap: {formatDPText(policy.daily_spend_cap ?? 500)}</span>
        </div>

        <label className="label">Recipient God</label>
        <select className="select" value={recipientId} onChange={(e) => setRecipientId(e.target.value)} required>
          {gods.map((g) => (
            <option key={g.god_id} value={g.god_id}>{g.godname} ({formatDPText(g.dp_balance)})</option>
          ))}
        </select>

        <label className="label">Your DP Spend (1 – {formatNumber(maxPerTx)} DP)</label>
        <input className="input tabular-nums" type="number" min={1} max={maxPerTx} value={spendAmount} onChange={(e) => setSpendAmount(e.target.value)} required />

        <label className="label">Blessing Note (Optional)</label>
        <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="For your World chronicles..." />

        <div className="card" style={{ background: "var(--bg-elevated)", marginTop: "0.85rem", padding: "0.75rem" }}>
          <div>Your Debit: <strong className="tabular-nums" style={{ color: "var(--rose)" }}>-{formatDPText(spendNum)}</strong></div>
          <div>Recipient Credit ({multiplier}x): <strong className="tabular-nums" style={{ color: "var(--emerald)" }}>+{formatDPText(spendNum * multiplier)}</strong></div>
          <div>Newly Issued Value ({multiplier - 1}x): <strong className="tabular-nums">{formatDPText(spendNum * (multiplier - 1))}</strong></div>
        </div>

        <button className="btn btn-primary tap-target" type="submit" disabled={sending || !recipientId || spendNum <= 0 || spendNum > maxPerTx}>
          {sending ? "Channeling DP..." : `Send ${formatDPText(spendNum)} Gift`}
        </button>
        {(!recipientId || spendNum <= 0 || spendNum > maxPerTx) && !sending && (
          <div className="disabled-reason">Enter a gift amount between 1 and {formatNumber(maxPerTx)} DP and choose a recipient to enable Send.</div>
        )}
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
