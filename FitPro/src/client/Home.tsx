import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useClientActions } from '../actions'
import { useDialog } from '../dialog'
import { cap, daysBetween, fmtCount, fmtDate, fmtDay, fmtDayLong, fmtDays, fmtMoney, fmtWhen, wdLong } from '../format'
import {
  activePause, addDays, attends, blockedReason, cancelDeadline, downloadIcs, effectiveEnd, isGroup, isLate, membershipInfo, todayStr, upcomingFor,
  type MInfo,
} from '../lib'
import { errMsg } from '../remote'
import { useStore } from '../store'
import type { Client, Session } from '../types'
import { Icon } from '../ui'
import { CancelSheet, SessionSheet, sessionTitle } from './sheets'

const SEEN = 'fitpro-seen-v1'
function loadSeen(): string[] {
  try { return JSON.parse(localStorage.getItem(SEEN) ?? '[]') } catch { return [] }
}

export default function Home({ clientId }: { clientId: string }) {
  const { db } = useStore()
  const act = useClientActions(clientId)
  const { toast } = useDialog()
  const nav = useNavigate()
  const [cancel, setCancel] = useState<Session | null>(null)
  const [open, setOpen] = useState<Session | null>(null)
  const [seen, setSeen] = useState(loadSeen)
  const client = db.clients.find(c => c.id === clientId)
  if (!client) return null

  const today = todayStr()
  const now = new Date()
  const upcoming = upcomingFor(db, clientId, now)
  const [next, ...rest] = upcoming
  const info = membershipInfo(client, db.sessions)
  const blocked = blockedReason(client, info)
  const notices = db.sessions.filter(s => attends(s, clientId) && s.status === 'cancelled' && s.cancelledBy === 'trainer'
    && s.date >= today && !seen.includes(s.id))
  const waits = db.waitlist.filter(w => w.clientId === clientId && w.date >= today)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  const groups = db.sessions
    .filter(s => isGroup(s) && s.status === 'planned' && s.date <= addDays(today, 7) && new Date(`${s.date}T${s.time}`) > now
      && !attends(s, clientId) && !(s.waitlist ?? []).includes(clientId))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .slice(0, 2)

  const dismiss = (id: string) => {
    const n = [...seen, id]
    setSeen(n)
    try { localStorage.setItem(SEEN, JSON.stringify(n)) } catch { /* bez trajnog pamćenja */ }
  }
  const join = async (s: Session) => {
    try {
      const r = await act.joinGroup(s.id)
      toast(r === 'waiting' ? 'Grupa je puna, upisan si na listu čekanja' : `Prijavljen si: ${s.title}, ${fmtDay(s.date)} u ${s.time}`)
    } catch (e) { toast('Nije uspelo: ' + errMsg(e)) }
  }
  const unwait = async (id: string) => {
    try { await act.unwait(id); toast('Uklonjeno sa liste čekanja') } catch (e) { toast('Nije uspelo: ' + errMsg(e)) }
  }

  return (
    <>
      <p className="muted hello-date">{cap(wdLong(today))}, {fmtDate(today)}</p>
      <h2 className="hello">Zdravo, {client.name.split(' ')[0]}</h2>

      {notices.map(s => (
        <div key={s.id} className="notice">
          <p>{isGroup(s)
            ? <><b>Otkazan je grupni trening</b> {s.title}, {fmtDay(s.date)} u {s.time}.</>
            : <><b>Trener ne može</b> {fmtDay(s.date)} u {s.time}. Izaberi drugo vreme.</>}</p>
          <div className="row">
            <button className="sm" onClick={() => { dismiss(s.id); nav('/book') }}>Izaberi drugo vreme</button>
            <button className="sm ghost" onClick={() => dismiss(s.id)}>U redu</button>
          </div>
        </div>
      ))}

      {next ? <NextCard s={next} client={client} onCancel={() => setCancel(next)} />
        : <div className="hero empty"><p className="lbl">Sledeći trening</p><p className="when">Nemaš zakazan trening</p></div>}

      {blocked
        ? <p className="notice">{blocked}</p>
        : <Link to="/book" className="primary">Zakaži trening</Link>}

      <Membership client={client} info={info} />

      {rest.length > 0 && <p className="sec">Ostali zakazani</p>}
      {rest.map(s => (
        <button key={s.id} className="line" onClick={() => setOpen(s)}>
          <span className="grow"><b>{fmtDay(s.date)} u {s.time}</b><br />
            <span className="muted">{isGroup(s) ? s.title : `${s.duration} min`}</span></span>
          {s.status === 'requested' && <span className="badge expiring">Čeka potvrdu</span>}
          <Icon n="chev" size={18} />
        </button>
      ))}

      {waits.length > 0 && <p className="sec">Čekaš da se oslobodi</p>}
      {waits.map(w => (
        <div key={w.id} className="line">
          <span className="grow"><b>{fmtDay(w.date)} u {w.time}</b><br /><span className="muted">Ako se oslobodi, trening dobijaš automatski</span></span>
          <button className="sm ghost" onClick={() => unwait(w.id)}>Ukloni</button>
        </div>
      ))}

      {!blocked && groups.length > 0 && <p className="sec">Grupni treninzi ove nedelje</p>}
      {!blocked && groups.map(s => {
        const left = (s.capacity ?? 0) - (s.participants?.length ?? 0)
        return (
          <div key={s.id} className="line">
            <span className="grow"><b>{s.title}</b><br />
              <span className="muted">{fmtDay(s.date)} u {s.time} · {left > 0 ? fmtCount(left, 'slobodno mesto', 'slobodna mesta', 'slobodnih mesta') : 'popunjeno'}</span></span>
            <button className="sm" onClick={() => join(s)}>{left > 0 ? 'Prijavi se' : 'Lista čekanja'}</button>
          </div>
        )
      })}

      {cancel && <CancelSheet s={cancel} clientId={clientId} onClose={() => setCancel(null)} />}
      {open && <SessionSheet s={open} onClose={() => setOpen(null)} onCancel={() => { setCancel(open); setOpen(null) }} />}
    </>
  )
}

function NextCard({ s, client, onCancel }: { s: Session; client: Client; onCancel: () => void }) {
  const { db } = useStore()
  const nav = useNavigate()
  const plan = db.plans.find(p => p.id === s.planId)
  const pkg = client.membership?.type === 'package'
  const group = isGroup(s)
  return (
    <div className="hero">
      <div className="row">
        <span className="lbl">Sledeći trening</span>
        {s.status === 'requested' && <span className="badge expiring">Čeka potvrdu trenera</span>}
        {group && s.status !== 'requested' && <span className="badge">Grupni</span>}
      </div>
      <p className="when">{fmtDayLong(s.date)}</p>
      <p className="big">{s.time}</p>
      <p className="meta">{s.duration} min{group && ` · ${s.title}`}{plan && <> · <Link to="/plan">{plan.name} ›</Link></>}</p>
      <div className="acts">
        {!group && <button className="ghost" onClick={() => nav(`/book?move=${s.id}`)}>Pomeri</button>}
        <button className="ghost" onClick={onCancel}>{group ? 'Odjavi se' : s.status === 'requested' ? 'Povuci zahtev' : 'Otkaži'}</button>
        {s.status === 'planned' && (
          <button className="ghost io" aria-label="Dodaj u kalendar" title="Dodaj u kalendar" onClick={() => downloadIcs(s, sessionTitle(s))}><Icon n="cal" /></button>
        )}
      </div>
      {pkg && s.status === 'planned' && (isLate(s, db.settings.lateHours)
        ? <p className="note warn"><Icon n="alert" size={16} />Otkazivanje se sada računa kao iskorišćen trening</p>
        : <p className="note"><Icon n="clock" size={16} />Besplatno otkazivanje do {fmtWhen(cancelDeadline(s, db.settings.lateHours))}</p>)}
    </div>
  )
}

function Membership({ client, info }: { client: Client; info: MInfo }) {
  const m = client.membership
  if (!m) return null
  const today = todayStr()
  let line: React.ReactNode
  let pct = 0
  if (info.status === 'paused') {
    line = <>Pauzirana do <b>{fmtDate(activePause(m)!.to)}</b></>
  } else if (m.type === 'package') {
    line = info.status === 'expired' ? <b>Paket je potrošen</b> : <>Preostalo <b>{info.remaining} od {m.totalSessions}</b> treninga</>
    pct = m.totalSessions ? info.remaining / m.totalSessions : 0
  } else {
    const end = effectiveEnd(m)
    const left = daysBetween(today, end)
    const total = Math.max(1, daysBetween(m.startDate, end))
    line = left < 0 ? <b>Članarina je istekla</b> : <>Važi do <b>{fmtDate(end)}</b> · još {fmtDays(left)}</>
    pct = Math.min(1, Math.max(0, left / total))
  }
  return (
    <div className="mcard">
      <div className="row"><span className="lbl">Članarina</span><span className="muted">{m.type === 'package' ? `paket od ${m.totalSessions}` : 'mesečna'}</span></div>
      <p className="mline">{line}</p>
      {info.status !== 'paused' && <div className="bar"><i style={{ width: `${Math.round(pct * 100)}%` }} /></div>}
      {info.debt > 0 && <p className="due">Za uplatu: {fmtMoney(info.debt)}</p>}
    </div>
  )
}
