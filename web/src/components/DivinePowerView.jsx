import React, { useEffect, useState } from "react";
import { api } from "../api";

export default function DivinePowerView({ activeGod, onRefreshDashboard, notify }) {
  const [ledgerData, setLedgerData] = useState({ account: null, transactions: [], gift_policy: {} });
  const [gods, setGods] = useState([]);
  const [recipientId, setRecipientId] = useState("");
  const [spendAmount, setSpendAmount] = useState(10);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);

  const loadData = async () => {
    try {
      const [led, lb] = await Promise.all([api.getDpLedger(), api.getLeaderboard("angels")]);
      setLedgerData(led);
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

  return (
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
  );
}
