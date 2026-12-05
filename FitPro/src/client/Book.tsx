import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useClientActions } from '../actions'
import { useDialog } from '../dialog'
import { dayOfMonth, fmtCount, fmtDay, fmtDayLong, fmtWhen, monthLong, plural, toMin, wdShort } from '../format'
import {
  addDays, attends, blockedReason, cancelDeadline, daySlots, habitSlot, isGroup, isLate, membershipInfo, startsAt, todayStr,
} from '../lib'
import { errMsg } from '../remote'
import { useStore } from '../store'
import type { Session } from '../types'
import { Icon, Sheet } from '../ui'
import { CancelSheet, useCalendar } from './sheets'

interface Pick { date: string; time: string; wait?: boolean }
interface Done { date: string; time: string; kind: 'requested' | 'planned' | 'wait'; moved?: boolean }
type Kind = 'free' | 'mine' | 'group' | 'other'

const PARTS: [string, (m: number) => boolean][] = [
  ['Pre podne', m => m < 12 * 60],
  ['Popodne', m => m >= 12 * 60 && m < 17 * 60],
  ['Uveče', m => m >= 17 * 60],
]

export default function Book({ clientId }: { clientId: string }) {
  const { db } = useStore()
  const act = useClientActions(clientId)
  const { toast } = useDialog()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const moveId = params.get('move')
  const [tab, setTab] = useState<'trainer' | 'group'>('trainer')
  const [waitMode, setWaitMode] = useState(false)
  const [day, setDay] = useState<string | null>(null)
  const [pick, setPick] = useState<Pick | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  const [busy, setBusy] = useState(false)
  const [cancel, setCancel] = useState<Session | null>(null)
  const today = todayStr()

  const move = db.sessions.find(s => s.id === moveId && s.clientId === clientId && !isGroup(s)
    && (s.status === 'planned' || s.status === 'requested')) ?? null

  // Naredne dve nedelje: svako vreme je slobodno, moje, grupni trening ili zauzeto (može lista čekanja).
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => {
    const date = addDays(today, i)
    const slots = daySlots(db, date).map(s => ({
      time: s.time,
      kind: (s.free ? 'free' : s.taken && attends(s.taken, clientId) ? 'mine' : s.taken && isGroup(s.taken) ? 'group' : 'other') as Kind,
    }))
    return { date, slots, free: slots.filter(s => s.kind === 'free').length, waitable: slots.filter(s => s.kind === 'other').length }
  }), [db, today, clientId])

  const client = db.clients.find(c => c.id === clientId)
  if (!client) return null
  const info = membershipInfo(client, db.sessions)
  const blocked = blockedReason(client, info)
  const usable = (d: typeof days[number]) => (waitMode ? d.waitable > 0 : d.free > 0)
  const selected = days.find(d => d.date === day && usable(d)) ?? days.find(usable) ?? null
  const habit = !move && !blocked && !waitMode ? habitSlot(db, clientId) : null
  const myWaits = db.waitlist.filter(w => w.clientId === clientId)

  const confirm = async () => {
    if (!pick) return
    setBusy(true)
    try {
      if (pick.wait) {
        await act.wait(pick.date, pick.time)
        setDone({ date: pick.date, time: pick.time, kind: 'wait' })
      } else {
        const status = move ? await act.reschedule(move, pick.date, pick.time) : await act.book(pick.date, pick.time)
        setDone({ date: pick.date, time: pick.time, kind: status === 'planned' ? 'planned' : 'requested', moved: !!move })
      }
      setPick(null)
    } catch (e) {
      toast('Nije uspelo: ' + errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  if (done) return <Success done={done} slot={db.settings.slot} clientId={clientId} onDone={() => nav('/')} />

  return (
    <>
      <div className="bhead">
        <button className="iconbtn" aria-label="Nazad" onClick={() => nav('/')}><Icon n="back" /></button>
        <h2>{move ? 'Pomeri trening' : 'Zakaži trening'}</h2>
      </div>

      {move ? (
        <div className="line static"><Icon n="swap" size={18} /><span className="grow">Pomeraš <b>{fmtDay(move.date)} u {move.time}</b>. Izaberi novo vreme.</span></div>
      ) : (
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={tab === 'trainer'} className={tab === 'trainer' ? 'on' : ''} onClick={() => setTab('trainer')}>Sa trenerom</button>
          <button role="tab" aria-selected={tab === 'group'} className={tab === 'group' ? 'on' : ''} onClick={() => setTab('group')}>Grupni</button>
        </div>
      )}

      {blocked ? (
        <div className="notice">{blocked}</div>
      ) : tab === 'group' && !move ? (
        <Groups clientId={clientId} onLeave={setCancel} />
      ) : (
        <>
          {habit && (
            <div className="sug">
              <span><span className="muted">Tvoj uobičajeni termin</span><br /><b>{fmtDayLong(habit.date)} u {habit.time}</b></span>
              <button className="sm" onClick={() => setPick(habit)}>Zakaži</button>
            </div>
          )}
          {waitMode && <p className="notice soft">Izaberi zauzeto vreme koje ti odgovara. Ako se oslobodi, trening dobijaš automatski.</p>}

          {!selected ? (
            <p className="muted">{waitMode ? 'U naredne dve nedelje nema zauzetih vremena za listu čekanja.' : 'U naredne dve nedelje nema slobodnih treninga. Javi se treneru.'}</p>
          ) : (
            <>
              <p className="month">{monthLong(selected.date)}</p>
              <div className="strip" role="listbox" aria-label="Izaberi dan">
                {days.map(d => (
                  <button key={d.date} role="option" aria-selected={d.date === selected.date}
                    className={`dayb${d.date === selected.date ? ' sel' : ''}`} disabled={!usable(d)} onClick={() => setDay(d.date)}
                    aria-label={`${fmtDay(d.date)}${usable(d) ? '' : ', nema mesta'}`}>
                    <i>{d.date === today ? 'danas' : wdShort(d.date)}</i><b>{dayOfMonth(d.date)}</b><em className={usable(d) ? '' : 'no'} />
                  </button>
                ))}
              </div>
              {PARTS.map(([label, test]) => {
                const list = selected.slots.filter(s => test(toMin(s.time)))
                if (!list.length) return null
                return (
                  <div key={label} className="tgroup">
                    <p>{label}</p>
                    <div className="times">
                      {list.map(s => {
                        if (waitMode) {
                          if (s.kind !== 'other') return <span key={s.time} className="t off" aria-label={`${s.time}, nije za listu čekanja`}>{s.time}</span>
                          const waiting = myWaits.some(w => w.date === selected.date && w.time === s.time)
                          return waiting
                            ? <span key={s.time} className="t mine" title="Već čekaš ovo vreme"><Icon n="clock" size={14} />{s.time}</span>
                            : <button key={s.time} className="t wait" onClick={() => setPick({ date: selected.date, time: s.time, wait: true })}>{s.time}</button>
                        }
                        if (s.kind === 'free') return <button key={s.time} className="t" onClick={() => setPick({ date: selected.date, time: s.time })}>{s.time}</button>
                        if (s.kind === 'mine') return <span key={s.time} className="t mine" title="Tvoj trening"><Icon n="check" size={14} />{s.time}</span>
                        return <span key={s.time} className="t off" aria-label={`${s.time}, zauzeto`}>{s.time}</span>
                      })}
                    </div>
                  </div>
                )
              })}
            </>
          )}
          {!move && (
            <button className="textbtn" onClick={() => { setWaitMode(!waitMode); setDay(null) }}>
              {waitMode ? 'Nazad na slobodna vremena' : 'Nijedno vreme ne odgovara? Javi mi kad se oslobodi'}
            </button>
          )}
        </>
      )}

      {pick && <ConfirmSheet pick={pick} move={move} clientId={clientId} busy={busy} onConfirm={confirm} onClose={() => setPick(null)} />}
      {cancel && <CancelSheet s={cancel} clientId={clientId} onClose={() => setCancel(null)} />}
    </>
  )
}

function ConfirmSheet({ pick, move, clientId, busy, onConfirm, onClose }: {
  pick: Pick; move: Session | null; clientId: string; busy: boolean; onConfirm: () => void; onClose: () => void
}) {
  const { db } = useStore()
  const st = db.settings
  const auto = st.autoConfirm
  const pkg = db.clients.find(c => c.id === clientId)?.membership?.type === 'package'
  const deadline = cancelDeadline(pick, st.lateHours)
  const h = `${st.lateHours} ${plural(st.lateHours, 'sata', 'sata', 'sati')}`
  const moveCostly = !!move && pkg && isLate(move, st.lateHours)
  const label = pick.wait ? 'Upiši me na listu čekanja' : move ? 'Pomeri trening' : auto ? 'Zakaži' : 'Pošalji zahtev'
  return (
    <Sheet onClose={onClose} label="Potvrda">
      <p className="muted">{pick.wait ? 'Lista čekanja' : move ? 'Proveri pa pomeri' : auto ? 'Proveri pa zakaži' : 'Proveri pa pošalji'}</p>
      <p className="when">{fmtDayLong(pick.date)}</p>
      <p className="big">{pick.time}</p>
      <p className="meta">{st.slot} min · trening sa trenerom</p>
      <ul className="facts">
        {pick.wait ? (
          <li><Icon n="clock" size={18} />Ovo vreme je zauzeto. Ako se oslobodi, trening dobijaš automatski.</li>
        ) : (
          <>
            {move && <li><Icon n="swap" size={18} />Umesto: {fmtDay(move.date)} u {move.time}</li>}
            {!auto && <li><Icon n="check" size={18} />Trener potvrđuje, a status vidiš na početnoj</li>}
            {pkg && (deadline > new Date()
              ? <li><Icon n="clock" size={18} />Besplatno otkazivanje do {fmtWhen(deadline)}</li>
              : <li><Icon n="alert" size={18} />Do treninga je manje od {h}: {auto ? 'otkazivanje' : 'kad trener potvrdi, otkazivanje'} se računa kao iskorišćen trening</li>)}
          </>
        )}
      </ul>
      {moveCostly && (
        <div className="warnbox"><Icon n="alert" size={18} /><p>Stari trening je za manje od {h}, pa se računa kao iskorišćen.</p></div>
      )}
      <button className="primary" disabled={busy} onClick={onConfirm}>{busy ? 'Šaljem…' : label}</button>
      <button className="textbtn" onClick={onClose}>Nazad</button>
    </Sheet>
  )
}

function Groups({ clientId, onLeave }: { clientId: string; onLeave: (s: Session) => void }) {
  const { db } = useStore()
  const act = useClientActions(clientId)
  const { toast } = useDialog()
  const now = new Date()
  const today = todayStr()
  const list = db.sessions
    .filter(s => isGroup(s) && s.status === 'planned' && s.date <= addDays(today, 14) && startsAt(s) > now)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); toast(ok) } catch (e) { toast('Nije uspelo: ' + errMsg(e)) }
  }
  if (!list.length) return <p className="muted">Trener nema zakazanih grupnih treninga u naredne dve nedelje.</p>
  return (
    <>
      {list.map(s => {
        const n = s.participants?.length ?? 0
        const left = (s.capacity ?? 0) - n
        const inIt = attends(s, clientId)
        const pos = (s.waitlist ?? []).indexOf(clientId)
        const plan = db.plans.find(p => p.id === s.planId)
        return (
          <div key={s.id} className="line">
            <span className="grow">
              <b>{s.title}</b><br />
              <span className="muted">{fmtDayLong(s.date)} u {s.time}{plan && ` · ${plan.name}`}</span><br />
              {inIt ? <span className="badge active">Prijavljen si</span>
                : pos >= 0 ? <span className="badge expiring">Lista čekanja: {pos + 1}. mesto</span>
                : <span className="muted">{left > 0 ? fmtCount(left, 'slobodno mesto', 'slobodna mesta', 'slobodnih mesta') : 'Popunjeno'}</span>}
            </span>
            {inIt ? <button className="sm ghost" onClick={() => onLeave(s)}>Odjavi se</button>
              : pos >= 0 ? <button className="sm ghost" onClick={() => run(() => act.leaveGroupWaitlist(s.id), 'Uklonjeno sa liste čekanja')}>Ukloni</button>
              : <button className="sm" onClick={() => run(() => act.joinGroup(s.id), left > 0 ? `Prijavljen si: ${s.title}` : 'Upisan si na listu čekanja')}>{left > 0 ? 'Prijavi se' : 'Lista čekanja'}</button>}
          </div>
        )
      })}
    </>
  )
}

function Success({ done, slot, clientId, onDone }: { done: Done; slot: number; clientId: string; onDone: () => void }) {
  const addCal = useCalendar()
  const title = done.kind === 'wait' ? 'Na listi si čekanja'
    : done.moved ? 'Trening je pomeren'
    : done.kind === 'planned' ? 'Trening je zakazan' : 'Zahtev je poslat'
  const sub = done.kind === 'wait' ? 'Ako se ovo vreme oslobodi, trening dobijaš automatski.'
    : done.kind === 'planned' ? 'Vidimo se na treningu.'
    : done.moved ? 'Novo vreme čeka potvrdu trenera. Status vidiš na početnoj.'
    : 'Trener potvrđuje. Status vidiš na početnoj.'
  const ics: Session = { id: `${done.date}-${done.time}`, clientId, date: done.date, time: done.time, duration: slot, note: '', status: 'planned' }
  return (
    <div className="success">
      <div className={`okc${done.kind === 'wait' ? ' wait' : ''}`}><Icon n={done.kind === 'wait' ? 'clock' : 'check'} size={40} /></div>
      <h2>{title}</h2>
      <p className="when">{fmtDayLong(done.date)} u {done.time}</p>
      <p className="muted">{sub}</p>
      {done.kind === 'planned' && (
        <button className="ghost wide" onClick={() => addCal(ics)}><Icon n="cal" size={18} /> Dodaj u kalendar</button>
      )}
      <button className="primary" onClick={onDone}>Gotovo</button>
    </div>
  )
}
