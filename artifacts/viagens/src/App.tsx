import { useEffect, useMemo, useState } from 'react';
import {
  Banknote, CalendarDays, ChevronDown, ChevronLeft, ChevronRight,
  CircleCheck, Route as RouteIcon, Wallet,
} from 'lucide-react';

type Trip = {
  id: number; when: string; orig?: string; via?: string; dest: string;
  desc?: string; km: number; rate: number; desl?: number; deslRate?: number;
  paidAt?: string; basePaid?: boolean;
};
type Mode = 'dia' | 'sem' | 'mes' | 'per';
type State = {
  mode: Mode; pre: string; from: string; to: string; ref: Date;
  desl: boolean; desc: boolean; conf: boolean; undo: number[] | null;
};

const TRIPS: Trip[] = [
  { id: 1, when: '2026-11-24T07:00', orig: 'Conveniência Posto Picapau', dest: 'Casa no Riacho das Pedras', km: 6, rate: 1 },
  { id: 2, when: '2026-11-24T11:00', orig: 'Casa no Riacho das Pedras', dest: 'Shopping Itaú', km: 4, rate: 1 },
  { id: 3, when: '2026-11-24T23:00', orig: 'Shopping Itaú', dest: 'Casa no Riacho das Pedras', km: 4, rate: 1 },
  { id: 4, when: '2026-11-25T18:45', orig: 'Casa no Riacho das Pedras', dest: 'Conveniência Posto Picapau via Expressa', km: 5, rate: 1, desl: 2 },
  { id: 5, when: '2026-11-26T07:00', orig: 'Conveniência Posto Picapau', via: 'Posto de saúde', dest: 'Casa no Riacho das Pedras', km: 9, rate: 1, desl: 0 },
  { id: 6, when: '2026-11-27T18:50', orig: 'Casa no Riacho das Pedras', dest: 'Conveniência Posto Picapau via Expressa', km: 5, rate: 1, desl: 15 },
  { id: 7, when: '2026-11-28T07:00', orig: 'Conveniência Posto Picapau', dest: 'Casa no Riacho das Pedras', km: 6, rate: 1 },
  { id: 8, when: '2026-11-28T10:50', orig: 'Casa no Riacho das Pedras', dest: 'Shopping Itaú', km: 4, rate: 1 },
  { id: 9, when: '2026-11-28T23:20', orig: 'Shopping Itaú', dest: 'Casa no Riacho das Pedras', km: 4, rate: 1 },
  { id: 10, when: '2026-11-29T18:45', orig: 'Casa no Riacho das Pedras', dest: 'Conveniência Posto Picapau via Expressa', km: 5, rate: 1, desl: 5 },
  { id: 11, when: '2026-12-01T12:20', orig: 'Shopping Itaú', dest: 'Bairro Retiro, Contagem', desc: 'Casa da amiga', km: 20, rate: 1, desl: 5 },
];
const DESTS = ['Conveniência Posto Picapau via Expressa', 'Shopping Itaú', 'Casa no Riacho das Pedras', 'Bairro Retiro, Contagem'];
const PRE = [['tudo', 'Tudo'], ['7', '7 dias'], ['30', '30 dias'], ['custom', 'Personalizado']];
const money = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const brDate = (s: string) => s.split('-').reverse().join('/');
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const monday = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;
const hhmm = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const colorOf = (name: string) => `hsl(var(--c${Math.max(0, DESTS.indexOf(name))}))`;
const total = (t: Trip, desl: boolean) => t.km * t.rate + (desl ? (t.desl || 0) * (t.deslRate ?? t.rate) : 0);
const shownKm = (t: Trip, desl: boolean) => t.km + (desl ? (t.desl || 0) : 0);

type Agg = { n: number; km: number; dk: number; rod: number; v: number; on: number; off: number };
const agg = (items: Trip[], desl: boolean): Agg => {
  const km = items.reduce((s, t) => s + t.km, 0);
  const dk = items.reduce((s, t) => s + (t.desl || 0), 0);
  return {
    n: items.length, km, dk, rod: km + dk,
    v: items.reduce((s, t) => s + total(t, desl), 0),
    on: items.reduce((s, t) => s + total(t, true), 0),
    off: items.reduce((s, t) => s + total(t, false), 0),
  };
};
const dateLabel = (trip: Trip) => {
  const d = new Date(trip.when);
  return d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
};
const initialTrips = () => {
  let saved: Record<string, string> = {};
  try { saved = JSON.parse(localStorage.getItem('viagens-pagos') || '{}') as Record<string, string>; } catch { /* local storage unavailable */ }
  return TRIPS.map(t => ({ ...t, basePaid: !!t.paidAt, paidAt: t.paidAt || saved[t.id] }));
};

function App() {
  const [trips, setTrips] = useState<Trip[]>(initialTrips);
  const [state, setState] = useState<State>(() => {
    let desl = true; let desc = true;
    try { desl = localStorage.getItem('viagens-desl') !== '0'; desc = localStorage.getItem('viagens-desc') !== '0'; } catch { /* local storage unavailable */ }
    return { mode: 'per', pre: 'tudo', from: '', to: '', ref: new Date(), desl, desc, conf: false, undo: null };
  });
  const [hash, setHash] = useState(window.location.hash);
  const [toast, setToast] = useState('');
  const [paymentTimer, setPaymentTimer] = useState<ReturnType<typeof setTimeout> | null>(null);
  const [previous, setPrevious] = useState('inicio');

  useEffect(() => {
    const onHash = () => { setHash(window.location.hash); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => () => { if (paymentTimer) clearTimeout(paymentTimer); }, [paymentTimer]);
  const update = (patch: Partial<State>) => setState(s => ({ ...s, ...patch }));
  const range = (): [string, string] | null => {
    const { mode, ref, from, to } = state;
    if (mode === 'per') return (from || to) ? [from || '0000-01-01', to || '9999-12-31'] : null;
    if (mode === 'dia') return [ymd(ref), ymd(ref)];
    if (mode === 'sem') { const m = monday(ref); return [ymd(m), ymd(addDays(m, 6))]; }
    return [ymd(new Date(ref.getFullYear(), ref.getMonth(), 1)), ymd(new Date(ref.getFullYear(), ref.getMonth() + 1, 0))];
  };
  const rg = range();
  const periodLabel = () => {
    const td = ymd(new Date());
    if (!rg) return 'Todas as viagens';
    if (state.mode === 'per') {
      const f = state.from ? brDate(state.from) : ''; const t = state.to ? brDate(state.to) : '';
      return f && t ? `${f} a ${t}` : f ? `A partir de ${f}` : `Até ${t}`;
    }
    if (state.mode === 'dia') {
      if (rg[0] === td) return 'Hoje';
      if (rg[0] === ymd(addDays(new Date(), -1))) return 'Ontem';
      return cap(state.ref.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }));
    }
    if (state.mode === 'sem') return rg[0] <= td && td <= rg[1] ? 'Esta semana' : `${brDate(rg[0]).slice(0, 5)} a ${brDate(rg[1]).slice(0, 5)}`;
    return cap(state.ref.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }));
  };
  const canNext = () => !!rg && rg[1] < ymd(new Date());
  const periodTrips = useMemo(() => trips.filter(t => !rg || (t.when.slice(0, 10) >= rg[0] && t.when.slice(0, 10) <= rg[1])), [trips, rg?.[0], rg?.[1]]);
  const openTrips = periodTrips.filter(t => !t.paidAt);
  const allOpen = trips.filter(t => !t.paidAt);
  const periodAgg = agg(periodTrips, state.desl);
  const openAgg = agg(openTrips, state.desl);
  const totalOpenAgg = agg(allOpen, state.desl);

  const shift = (direction: number) => {
    const r = state.ref;
    const ref = state.mode === 'dia' ? addDays(r, direction) : state.mode === 'sem' ? addDays(r, 7 * direction) : new Date(r.getFullYear(), r.getMonth() + direction, 1);
    update({ ref });
  };
  const setMode = (mode: Mode) => update({ mode, ref: new Date() });
  const setPreset = (id: string) => {
    const patch: Partial<State> = { pre: id };
    if (id === 'tudo') { patch.from = ''; patch.to = ''; }
    else if (id !== 'custom') {
      const today = new Date(); patch.from = ymd(addDays(today, -(Number(id) - 1))); patch.to = ymd(today);
    }
    update(patch);
  };
  const toggleDesl = () => {
    const desl = !state.desl;
    try { localStorage.setItem('viagens-desl', desl ? '1' : '0'); } catch { /* local storage unavailable */ }
    update({ desl });
  };
  const savePaid = (updated: Trip[]) => {
    try {
      const m: Record<number, string> = {};
      updated.forEach(t => { if (t.paidAt && !t.basePaid) m[t.id] = t.paidAt; });
      localStorage.setItem('viagens-pagos', JSON.stringify(m));
    } catch { /* local storage unavailable */ }
  };
  const payTrips = () => {
    const today = ymd(new Date());
    const ids = openTrips.map(t => t.id);
    const updated = trips.map(t => ids.includes(t.id) ? { ...t, paidAt: today } : t);
    setTrips(updated); savePaid(updated); update({ undo: ids, conf: false });
    if (paymentTimer) clearTimeout(paymentTimer);
    const timer = setTimeout(() => { update({ undo: null }); setToast(''); }, 30000);
    setPaymentTimer(timer);
  };
  const undoPayment = () => {
    const ids = state.undo || [];
    const updated = trips.map(t => ids.includes(t.id) && !t.basePaid ? { ...t, paidAt: undefined } : t);
    setTrips(updated); savePaid(updated); update({ undo: null, conf: false });
    if (paymentTimer) clearTimeout(paymentTimer);
    setToast('');
  };
  const setDesc = () => {
    const desc = !state.desc;
    try { localStorage.setItem('viagens-desc', desc ? '1' : '0'); } catch { /* local storage unavailable */ }
    update({ desc });
  };
  const goTrip = (id: number) => { setPrevious('inicio'); window.location.hash = `viagem-${id}`; };
  const goBack = () => { window.location.hash = previous; };

  const periodUI = () => (
    <div className="per">
      <div className="seg" role="group" aria-label="Período">
        {([['dia', 'Hoje'], ['sem', 'Semana'], ['mes', 'Mês'], ['per', 'Período']] as [Mode, string][]).map(([id, name]) =>
          <button key={id} type="button" aria-pressed={state.mode === id} onClick={() => setMode(id)}>
            {id === 'dia' && state.mode === 'dia' && ymd(state.ref) !== ymd(new Date()) ? 'Dia' : name}
          </button>)}
      </div>
      {state.mode !== 'per' ? <div className="pn">
        <button type="button" className="ib" aria-label="Período anterior" onClick={() => shift(-1)}><ChevronLeft size={20}/></button>
        <div className="pl">{periodLabel()}</div>
        <button type="button" className="ib" aria-label="Próximo período" disabled={!canNext()} onClick={() => shift(1)}><ChevronRight size={20}/></button>
      </div> : <>
        <div className="chips">{PRE.map(([id, name]) => <button key={id} className="chip" type="button" aria-pressed={state.pre === id} onClick={() => setPreset(id)}>{name}</button>)}</div>
        {state.pre === 'custom' && <div className="rg">
          {([['De', state.from, state.to, (v: string) => update({ from: v })], ['Até', state.to, state.from, (v: string) => update({ to: v })]] as [string, string, string, (v: string) => void][]).map(([label, value, bound, set]) =>
            <label className="fd" key={label}><span className="fl">{label}</span><div className="fv"><CalendarDays size={18}/><span>{value ? brDate(value) : 'Sem limite'}</span><input type="date" aria-label={label} value={value} min={label === 'Até' ? bound : undefined} max={label === 'De' ? bound : undefined} onChange={e => set(e.target.value)}/></div></label>)}
        </div>}
      </>}
    </div>
  );

  const statsDetails = () => {
    const km = periodAgg.km + (state.desl ? periodAgg.dk : 0);
    return <>
      <div className="detail-label">Detalhes</div>
      <div className="detail-breakdown">
        <div className="break-row"><span>Quilometragem total{periodAgg.dk > 0 ? ` · ${state.desl ? 'Com deslocamento' : 'Sem deslocamento'}` : ''}</span><b>{fmt(km)} km</b></div>
        <div className="break-row"><span>Valor médio por km</span><b>{km ? money(periodAgg.v / km) : '—'}</b></div>
        {periodAgg.dk > 0 && <div className="break-row"><span>Deslocamento · {state.desl ? 'Incluído' : 'Não considerado'}</span><b>{fmt(periodAgg.dk)} km</b></div>}
      </div>
    </>;
  };

  const listItem = (t: Trip) => {
    const d = new Date(t.when);
    return <div className="it" role="button" tabIndex={0} key={t.id} data-testid={`trip-row-${t.id}`} onClick={() => goTrip(t.id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') goTrip(t.id); }}>
      <span className="dot" style={{ background: colorOf(t.dest) }}/>
      <div className="mid"><div className="nm">{t.dest}</div><div className="dt">{[hhmm(d), t.orig ? `de ${t.orig}` : '', t.desc || ''].filter(Boolean).join(' · ')}</div></div>
      <div className="rt"><b>{money(total(t, state.desl))}</b><span>{fmt(shownKm(t, state.desl))} km</span>{t.paidAt && <div className="pill pg">Pago</div>}</div>
      <ChevronRight size={19}/>
    </div>;
  };
  const groupedList = (items: Trip[]) => {
    const sorted = [...items].sort((a, b) => b.when.localeCompare(a.when));
    const days = Array.from(new Set(sorted.map(t => t.when.slice(0, 10))));
    return days.map(day => {
      const group = sorted.filter(t => t.when.slice(0, 10) === day);
      return <div key={day}><div className="grp"><span>{dateLabel(group[0])}</span><span>{money(group.reduce((s, t) => s + total(t, state.desl), 0))}</span></div><div className="card list">{group.map(listItem)}</div></div>;
    });
  };
  const detailsComposition = () => {
    const kmTotal = state.desl ? openAgg.rod : openAgg.km;
    const displacementCount = openTrips.filter(t => (t.desl || 0) > 0).length;
    const tripValue = openAgg.off; const displacementValue = openAgg.on - openAgg.off; const hasDisplacement = openAgg.dk > 0;
    const pct = (x: number) => openAgg.v ? `${Math.round(x / openAgg.v * 100)}%` : '';
    return <div className="rb" hidden={!state.desc}>
      <div className="rt0">Composição do valor</div>
      {hasDisplacement && <div className="stk" aria-hidden="true">
        {tripValue > 0 && <i style={{ flex: tripValue, background: colorOf(DESTS[0]) }}/>}
        {state.desl && displacementValue > 0 && <i style={{ flex: displacementValue, background: colorOf('Shopping Itaú') }}/>}
      </div>}
      <div className="li"><span className="dot" style={{ background: colorOf(DESTS[0]) }}/><div className="mid"><div className="nm">Viagens</div><div className="sb">{fmt(openAgg.km)} km · {plural(openTrips.length, 'viagem', 'viagens')}</div></div><div className="rt"><b>{money(tripValue)}</b>{hasDisplacement && <span>{pct(tripValue)}</span>}</div></div>
      {hasDisplacement && <div className={`li${state.desl ? '' : ' off'}`}><span className="dot" style={{ background: colorOf('Shopping Itaú') }}/><div className="mid"><div className="nm">Deslocamento {!state.desl && <em className="tag">Não incluído</em>}</div><div className="sb">{fmt(openAgg.dk)} km · em {plural(displacementCount, 'viagem', 'viagens')}</div></div><div className="rt"><b>{money(displacementValue)}</b>{state.desl && <span>{pct(displacementValue)}</span>}</div></div>}
      <div className="tot"><b>Total a pagar <span className="sb">{fmt(kmTotal)} km</span></b><span className="am">{money(openAgg.v)}</span></div>
      <div className="mt"><div><div className="k">Média por km</div><div className="v">{kmTotal ? money(openAgg.v / kmTotal) : '—'}</div></div><div><div className="k">Média por viagem</div><div className="v">{money(openAgg.v / openTrips.length)}</div></div></div>
    </div>;
  };

  const home = () => <main className="shell">
    <h1>Viagens particulares</h1>
    <section className="card hero">
      {periodUI()}
      <div className="hdiv"/>
      <div className="l">{periodAgg.n ? `Total do período · ${plural(periodAgg.n, 'viagem', 'viagens')}` : 'Total do período'}</div>
      <div className="v">{money(periodAgg.v)}</div>
      {periodAgg.n > 0 && periodAgg.dk > 0 && <div className="s">{state.desl ? `${money(periodAgg.off)} viagem + ${money(periodAgg.on - periodAgg.off)} deslocamento` : `${money(periodAgg.off)} viagem · deslocamento não incluído`}</div>}
      {periodAgg.n === 0 ? <div className="s">Nenhuma viagem neste período</div> : statsDetails()}
      {periodAgg.n > 0 && <div className="hst" style={{ gridTemplateColumns: `repeat(${periodAgg.dk > 0 ? 3 : 1},1fr)` }}>
        {periodAgg.dk > 0 ? <>
          <div className={state.desl ? 'off' : ''}><div className="k">Corrida</div><div className="kk">{fmt(periodAgg.km)} km</div><div className="rs">{money(periodAgg.off)}</div></div>
          <div className={state.desl ? '' : 'off'}><div className="k">Deslocamento</div><div className="kk">{fmt(periodAgg.dk)} km</div><div className="rs">{money(periodAgg.on - periodAgg.off)}</div></div>
          <div><div className="k">Total</div><div className="kk">{fmt(periodAgg.rod)} km</div><div className="rs">{money(periodAgg.on)}</div></div>
        </> : <div><div className="k">Km rodados</div><div className="kk">{fmt(periodAgg.rod)} km</div></div>}
      </div>}
    </section>
    <button className="sw card" type="button" role="switch" aria-checked={state.desl} onClick={toggleDesl}>
      <RouteIcon size={20}/>
      <span className="swt"><b>Contar deslocamento</b><span>{state.desl ? 'Somando o km até o embarque' : 'Só o km da corrida'}</span></span>
      <span className="tg"><span className="kn"/></span>
    </button>

    {state.undo && <div className="card op ok"><CircleCheck size={22}/><div className="mid"><b>Pagamento registrado</b><span>{plural(state.undo.length, 'viagem', 'viagens')} · {money(trips.filter(t => state.undo?.includes(t.id)).reduce((s, t) => s + total(t, state.desl), 0))}</span></div><button className="pgc" type="button" onClick={undoPayment}>Desfazer</button></div>}
    {openTrips.length > 0 ? <section className="card rcp">
      <button className="rh" type="button" aria-expanded={state.desc} onClick={setDesc}>
        <div className="tp"><Wallet size={19}/><span>Em aberto · {plural(openTrips.length, 'viagem', 'viagens')}</span><ChevronDown size={19}/></div>
        <div className="hv">{money(openAgg.v)}</div>
        <div className="hs">{state.desl ? 'Viagens + deslocamento, a pagar' : 'Só viagens, a pagar'}</div>
      </button>
      {detailsComposition()}
      <div className="pgf">{!state.conf ? <button className="pgb" type="button" onClick={() => update({ conf: true })}><Banknote size={20}/>Pagar {money(openAgg.v)}</button> : <>
        <div className="pgq">Marcar {plural(openTrips.length, 'viagem', 'viagens')} como {openTrips.length === 1 ? 'paga' : 'pagas'} ({money(openAgg.v)})?</div>
        <div className="pgr"><button className="pgc" type="button" onClick={() => update({ conf: false })}>Cancelar</button><button className="pgb" type="button" onClick={payTrips}>Confirmar pagamento</button></div>
      </>}</div>
    </section> : totalOpenAgg.n > 0 ? <div className="card op ok"><CircleCheck size={22}/><div className="mid"><b>Nada em aberto neste período</b><span>{money(totalOpenAgg.v)} em aberto em outros períodos</span></div></div> : null}
    <div className="sec" id="lista" style={{ marginBottom: 4 }}>Histórico</div>
    {periodTrips.length === 0 ? <div className="card list" style={{ marginTop: 14 }}><div className="empty"><CircleCheck/><div>Nenhuma viagem neste período</div></div></div> : groupedList(periodTrips)}
  </main>;

  const keyValue = (label: string, value: string, big = false) => <div className={`kv${big ? ' big' : ''}`} key={label}><span>{label}</span><b>{value}</b></div>;
  const detail = () => {
    const id = Number(hash.slice('#viagem-'.length));
    const t = trips.find(x => x.id === id);
    if (!t) return <main className="shell"><button className="back" onClick={goBack}><ChevronLeft size={19}/>Voltar</button><div className="empty">Viagem não encontrada.</div></main>;
    const d = new Date(t.when); const fullKm = t.km + (t.desl || 0);
    const displacementValue = (t.desl || 0) * (t.deslRate ?? t.rate);
    return <main className="shell">
      <button className="back" type="button" onClick={goBack}><ChevronLeft size={19}/>Voltar</button>
      <h1>Viagem</h1>
      <div className="sub">{cap(d.toLocaleDateString('pt-BR', { weekday: 'long' }))}, {d.toLocaleDateString('pt-BR')} às {hhmm(d)}</div>
      <section className="card hero" style={{ marginTop: 14 }}>
        <div className="l">{t.paidAt ? 'Valor pago' : 'Valor a pagar'}</div>
        <div className="v">{money(total(t, state.desl))}</div>
        <div className="s">{fmt(shownKm(t, state.desl))} km · {state.desl && t.desl != null ? 'com deslocamento' : 'sem deslocamento'}</div>
      </section>
      <div className="sec" style={{ marginBottom: 10 }}>Trajeto</div>
      <section className="card route detail-card">
        {t.orig && <div className="p"><div className="k">Saída</div><div className="n">{t.orig}</div></div>}
        {t.via && <div className="p"><div className="k">Parada</div><div className="n">{t.via}</div></div>}
        <div className="p e"><div className="k">Destino</div><div className="n">{t.dest}</div>{t.desc && <div className="k">{t.desc}</div>}</div>
      </section>
      <div className="sec" style={{ marginBottom: 10 }}>Quilometragem</div>
      <section className="card detail-card">
        {keyValue('Km da corrida', `${fmt(t.km)} km`)}
        {keyValue('Km de deslocamento', t.desl != null ? `${fmt(t.desl)} km` : 'Não registrado')}
        {keyValue('Total rodado', `${fmt(fullKm)} km`, true)}
      </section>
      <div className="sec" style={{ marginBottom: 10 }}>Valor</div>
      <section className="card detail-card">
        {keyValue('Valor por km', money(t.rate))}
        {keyValue(`Corrida (${fmt(t.km)} km)`, money(t.km * t.rate))}
        {!!t.desl && keyValue(`Deslocamento (${fmt(t.desl)} km)`, money(displacementValue))}
        {t.desl ? <>{keyValue('Total com deslocamento', money(total(t, true)), state.desl)}{keyValue('Total sem deslocamento', money(total(t, false)), !state.desl)}</> : keyValue('Total', money(total(t, state.desl)), true)}
      </section>
      <div className="sec" style={{ marginBottom: 10 }}>Pagamento</div>
      <section className="card detail-card">
        {keyValue('Status', t.paidAt ? 'Pago' : 'A pagar', true)}
        {t.paidAt && keyValue('Pago em', brDate(t.paidAt))}
      </section>
    </main>;
  };

  const isDetail = hash.startsWith('#viagem-');
  return <>
    <div id="app">{isDetail ? detail() : home()}</div>
    {toast && <div className="toast" role="status">{toast}</div>}
  </>;
}

export default App;
