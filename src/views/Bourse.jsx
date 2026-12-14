import { useState } from 'react';
import { useStore } from '../lib/store.js';
import { Icon, Modal, Empty } from '../components/ui.jsx';
import { fmtDateFull, fmtDateShort, ymd, today, parseYmd } from '../lib/dates.js';
import * as A from '../lib/actions.js';

const eur = (n) => (n ?? 0).toLocaleString('fr-FR', { maximumFractionDigits: 0 }) + ' €';
const pct = (n) => (n >= 0 ? '+' : '') + n.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' %';
const COLORS = ['#E53935', '#3E63DD', '#30A46C', '#8E4EC6', '#E5A000', '#00A2C7'];

/** Bourse (perso) : un simple compte rendu par compte et par date (valeur, capital investi, frais). */
export default function Bourse() {
  const data = useStore((s) => s.data);
  const rows = data.broker_snapshots.filter((r) => !r.deleted_at).sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date));
  const accounts = [...new Set(rows.map((r) => r.account_name))];
  const [edit, setEdit] = useState(null);
  const [acc, setAcc] = useState('all');
  const latest = accounts.map((a) => rows.filter((r) => r.account_name === a).at(-1));
  const tot = latest.reduce((o, r) => ({ value: o.value + Number(r.value), invested: o.invested + Number(r.invested), fees: o.fees + Number(r.fees) }), { value: 0, invested: 0, fees: 0 });
  const gain = tot.value - tot.invested - tot.fees;
  const shown = rows.filter((r) => acc === 'all' || r.account_name === acc).slice().reverse();

  return (
    <div className="page-inner">
      <div className="page-head">
        <div className="grow"><h1><Icon name="lock" size={18} /> Bourse</h1><p>Visible par toi seul. Un bilan par compte et par date : valeur du portefeuille, capital investi et frais.</p></div>
        <button className="btn primary" onClick={() => setEdit({ isNew: true, row: { account_name: accounts[0] || '', snapshot_date: ymd(today()), value: '', invested: latest[0]?.invested ?? '', fees: latest[0]?.fees ?? 0, note: '' } })}><Icon name="plus" size={16} />Nouveau bilan</button>
      </div>
      {rows.length === 0 ? <Empty icon="wallet">Aucun bilan pour l'instant. Ajoute la valeur de ton compte à une date pour commencer le suivi.</Empty> : <>
        <div className="stats" style={{ marginBottom: 16 }}>
          <div className="card stat"><div className="v">{eur(tot.value)}</div><div className="l">Valeur totale</div></div>
          <div className="card stat"><div className="v">{eur(tot.invested)}</div><div className="l">Capital investi</div></div>
          <div className="card stat"><div className="v">{eur(tot.fees)}</div><div className="l">Frais cumulés</div></div>
          <div className={'card stat ' + (gain >= 0 ? 'ok' : 'danger')}><div className="v">{eur(gain)}</div><div className="l">Gain net ({tot.invested ? pct((gain / tot.invested) * 100) : '–'})</div></div>
        </div>
        <div className="cards" style={{ marginBottom: 16 }}>
          {accounts.map((a, k) => {
            const r = latest[k]; const g = r.value - r.invested - r.fees;
            const hist = rows.filter((x) => x.account_name === a);
            return (
              <div key={a} className="card card-pad col" style={{ gap: 10 }}>
                <div className="row"><span className="dot" style={{ background: COLORS[k % COLORS.length] }} /><b className="grow">{a}</b><span className="small muted">au {fmtDateShort(r.snapshot_date)}</span></div>
                <div className="row" style={{ alignItems: 'baseline', gap: 10 }}><span style={{ font: '700 24px var(--display)' }}>{eur(r.value)}</span><span className={'pill ' + (g >= 0 ? 'ok' : 'danger')}>{eur(g)} · {r.invested ? pct((g / r.invested) * 100) : '–'}</span></div>
                <div className="small muted">Investi {eur(r.invested)} · frais {eur(r.fees)} · {hist.length} bilans</div>
              </div>
            );
          })}
        </div>
        <div className="card card-pad" style={{ marginBottom: 16 }}>
          <div className="row" style={{ marginBottom: 8 }}><h3 className="grow">Évolution de la valeur</h3>
            <div className="row small" style={{ gap: 12 }}>{accounts.map((a, k) => <span key={a} className="row" style={{ gap: 5 }}><span className="dot" style={{ background: COLORS[k % COLORS.length] }} />{a}</span>)}<span className="row muted" style={{ gap: 5 }}><span style={{ width: 14, borderTop: '2px dashed var(--muted)' }} />capital investi</span></div>
          </div>
          <Chart rows={rows} accounts={accounts} />
        </div>
      </>}
      {rows.length > 0 && <div className="card">
        <div className="card-pad row"><h3 className="grow">Historique</h3>
          <select className="select sm" value={acc} onChange={(e) => setAcc(e.target.value)} aria-label="Compte"><option value="all">Tous les comptes</option>{accounts.map((a) => <option key={a}>{a}</option>)}</select></div>
        <div className="scroll-x"><table className="table">
          <thead><tr><th>Date</th><th>Compte</th><th style={{ textAlign: 'right' }}>Valeur</th><th style={{ textAlign: 'right' }}>Investi</th><th style={{ textAlign: 'right' }}>Frais</th><th style={{ textAlign: 'right' }}>Gain net</th><th /></tr></thead>
          <tbody>{shown.map((r) => { const g = r.value - r.invested - r.fees; return (
            <tr key={r.id}>
              <td>{fmtDateFull(r.snapshot_date)}</td><td>{r.account_name}{r.note && <div className="small muted">{r.note}</div>}</td>
              <td className="tnum" style={{ textAlign: 'right' }}>{eur(r.value)}</td><td className="tnum" style={{ textAlign: 'right' }}>{eur(r.invested)}</td>
              <td className="tnum" style={{ textAlign: 'right' }}>{eur(r.fees)}</td>
              <td className={'tnum ' + (g >= 0 ? 'ok-text' : 'danger-text')} style={{ textAlign: 'right', fontWeight: 600 }}>{eur(g)}</td>
              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                <button className="btn sm ghost icon" aria-label="Modifier" onClick={() => setEdit({ row: r })}><Icon name="note" size={15} /></button>
                <button className="btn sm ghost icon" aria-label="Supprimer" onClick={() => A.trashSnapshot(r.id)}><Icon name="trash" size={15} /></button>
              </td>
            </tr>); })}</tbody>
        </table></div>
      </div>}
      {edit && <SnapshotModal {...edit} accounts={accounts} onClose={() => setEdit(null)} />}
    </div>
  );
}

function Chart({ rows, accounts }) {
  const W = 1100; const H = 300; const P = { l: 56, r: 12, t: 10, b: 26 };
  const dates = [...new Set(rows.map((r) => r.snapshot_date))].sort();
  if (dates.length < 2) return <div className="small muted">Il faut au moins deux dates pour tracer une courbe.</div>;
  const t0 = parseYmd(dates[0]).getTime(); const t1 = parseYmd(dates.at(-1)).getTime();
  const vals = rows.flatMap((r) => [Number(r.value), Number(r.invested)]);
  let lo = Math.min(...vals); let hi = Math.max(...vals); const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
  const x = (d) => P.l + ((parseYmd(d).getTime() - t0) / (t1 - t0 || 1)) * (W - P.l - P.r);
  const y = (v) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
  const ticks = Array.from({ length: 4 }, (_, k) => lo + ((hi - lo) * k) / 3);
  const path = (list, key) => list.map((r, k) => `${k ? 'L' : 'M'}${x(r.snapshot_date).toFixed(1)},${y(Number(r[key])).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Évolution de la valeur des comptes" style={{ display: 'block' }}>
      {ticks.map((v) => <g key={v}><line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={P.l - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{Math.round(v / 1000)} k€</text></g>)}
      {dates.filter((_, k) => k % Math.ceil(dates.length / 8) === 0 || k === dates.length - 1).map((d) => <text key={d} x={x(d)} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--muted)">{fmtDateShort(d)}</text>)}
      {accounts.map((a, k) => {
        const list = rows.filter((r) => r.account_name === a); const c = COLORS[k % COLORS.length];
        return <g key={a}>
          <path d={path(list, 'invested')} fill="none" stroke={c} strokeOpacity=".45" strokeWidth="1.5" strokeDasharray="4 4" />
          <path d={path(list, 'value')} fill="none" stroke={c} strokeWidth="2.5" strokeLinejoin="round" />
          {list.map((r) => <circle key={r.id} cx={x(r.snapshot_date)} cy={y(Number(r.value))} r="3.5" fill="var(--surface)" stroke={c} strokeWidth="2"><title>{`${a} · ${fmtDateShort(r.snapshot_date)} : ${eur(r.value)}`}</title></circle>)}
        </g>;
      })}
    </svg>
  );
}

function SnapshotModal({ row, isNew, accounts, onClose }) {
  const [f, setF] = useState(row);
  const set = (k, v) => setF((o) => ({ ...o, [k]: v }));
  const ok = f.account_name.trim() && f.snapshot_date && f.value !== '' && f.invested !== '';
  const save = () => {
    if (!ok) return;
    A.saveSnapshot({ ...f, account_name: f.account_name.trim(), value: Number(f.value), invested: Number(f.invested), fees: Number(f.fees || 0) }, isNew);
    onClose();
  };
  return (
    <Modal title={isNew ? 'Nouveau bilan' : 'Modifier le bilan'} onClose={onClose} footer={<><button className="btn ghost" onClick={onClose}>Annuler</button><button className="btn primary" disabled={!ok} onClick={save}>Enregistrer</button></>}>
      <div className="grid2">
        <div className="field"><label htmlFor="ba">Compte</label><input id="ba" list="bourse-accounts" className="input" value={f.account_name} onChange={(e) => set('account_name', e.target.value)} placeholder="Ex. PEA" />
          <datalist id="bourse-accounts">{accounts.map((a) => <option key={a} value={a} />)}</datalist></div>
        <div className="field"><label htmlFor="bd">Date</label><input id="bd" type="date" className="input" value={f.snapshot_date} onChange={(e) => set('snapshot_date', e.target.value)} /></div>
      </div>
      <div className="grid2">
        <div className="field"><label htmlFor="bv">Valeur du compte (€)</label><input id="bv" type="number" inputMode="decimal" className="input" value={f.value} onChange={(e) => set('value', e.target.value)} autoFocus /></div>
        <div className="field"><label htmlFor="bi">Capital investi (€)</label><input id="bi" type="number" inputMode="decimal" className="input" value={f.invested} onChange={(e) => set('invested', e.target.value)} /></div>
      </div>
      <div className="field"><label htmlFor="bf">Frais cumulés (€)</label><input id="bf" type="number" inputMode="decimal" className="input" value={f.fees} onChange={(e) => set('fees', e.target.value)} /></div>
      <div className="field"><label htmlFor="bn">Note</label><input id="bn" className="input" value={f.note || ''} onChange={(e) => set('note', e.target.value)} /></div>
    </Modal>
  );
}
