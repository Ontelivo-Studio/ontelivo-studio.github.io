import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useClientActions } from '../actions'
import { useDialog } from '../dialog'
import { fmtDayLong, fmtWhen, plural } from '../format'
import { cancelDeadline, downloadIcs, isGroup, isLate, membershipInfo } from '../lib'
import { errMsg } from '../remote'
import { useStore } from '../store'
import type { Session } from '../types'
import { Icon, Sheet } from '../ui'

export const sessionTitle = (s: Session) => (isGroup(s) ? `${s.title} - FitPro` : 'Trening - FitPro')

/** Dodavanje u kalendar telefona (.ics). Ugrađeni pregled (iframe) blokira preuzimanja, pa to i kažemo. */
export function useCalendar() {
  const { toast } = useDialog()
  return (s: Session) => {
    if (window.self !== window.top) return toast('Ovde je preuzimanje blokirano. U aplikaciji ovo dodaje trening u kalendar telefona.')
    downloadIcs(s, sessionTitle(s))
  }
}

/** Otkazivanje, povlačenje zahteva ili odjava sa grupnog, uvek sa jasnom posledicom. */
export function CancelSheet({ s, clientId, onClose }: { s: Session; clientId: string; onClose: () => void }) {
  const { db } = useStore()
  const act = useClientActions(clientId)
  const { toast } = useDialog()
  const nav = useNavigate()
  const [busy, setBusy] = useState(false)
  const client = db.clients.find(c => c.id === clientId)
  const info = client ? membershipInfo(client, db.sessions) : null
  const pkg = client?.membership?.type === 'package'
  const late = isLate(s, db.settings.lateHours)
  const costly = pkg && late
  const group = isGroup(s)
  const pending = s.status === 'requested'
  const hours = db.settings.lateHours
  const title = group ? 'Odjaviti se sa grupnog treninga?' : pending ? 'Povući zahtev?' : 'Otkazati trening?'
  const action = group ? 'Odjavi se' : pending ? 'Povuci zahtev' : 'Otkaži trening'

  const go = async () => {
    setBusy(true)
    try {
      await act.cancel(s, late)
      toast(group ? 'Odjavljen si sa grupnog treninga' : pending ? 'Zahtev je povučen' : 'Trening je otkazan')
      onClose()
    } catch (e) {
      toast('Nije uspelo: ' + errMsg(e))
      setBusy(false)
    }
  }
  const move = () => { onClose(); nav(`/book?move=${s.id}`) }

  return (
    <Sheet onClose={onClose} label={title}>
      <h3 className="ttl">{title}</h3>
      <p className="muted">{group && `${s.title} · `}{fmtDayLong(s.date)} u {s.time}</p>
      {pending && <p className="muted">Trener još nije potvrdio ovaj trening, pa se ništa ne troši.</p>}
      {costly && info && (
        <div className="warnbox">
          <Icon n="alert" size={18} />
          <p>Do treninga je manje od {hours} {plural(hours, 'sata', 'sata', 'sati')}, pa se računa kao iskorišćen.
            {' '}Ostaće ti <b>{Math.max(0, info.remaining - 1)} od {client!.membership!.totalSessions}</b> treninga.</p>
        </div>
      )}
      {costly ? (
        <>
          <button className="primary" onClick={onClose}>Zadrži trening</button>
          {!group && <button className="ghost wide" onClick={move}>Pomeri na drugi dan</button>}
          <button className="textbtn red" disabled={busy} onClick={go}>Ipak {action.toLowerCase()}</button>
        </>
      ) : (
        <>
          <button className="danger wide" disabled={busy} onClick={go}>{action}</button>
          {!group && <button className="ghost wide" onClick={move}>Pomeri na drugi dan</button>}
          <button className="textbtn" onClick={onClose}>Nazad</button>
        </>
      )}
    </Sheet>
  )
}

/** Detalji jednog zakazanog treninga sa akcijama. */
export function SessionSheet({ s, onClose, onCancel }: { s: Session; onClose: () => void; onCancel: () => void }) {
  const { db } = useStore()
  const nav = useNavigate()
  const addCal = useCalendar()
  const plan = db.plans.find(p => p.id === s.planId)
  const group = isGroup(s)
  const client = db.clients.find(c => s.clientId === c.id || (s.participants ?? []).includes(c.id))
  const pkg = client?.membership?.type === 'package'
  return (
    <Sheet onClose={onClose} label="Trening">
      <p className="muted">{group ? 'Grupni trening' : 'Trening sa trenerom'}</p>
      <div className="when">{fmtDayLong(s.date)}</div>
      <div className="big">{s.time}</div>
      <p className="meta">{s.duration} min{group && ` · ${s.title}`}{plan && ` · ${plan.name}`}</p>
      {s.status === 'requested' && <p><span className="badge expiring">Čeka potvrdu trenera</span></p>}
      {pkg && s.status === 'planned' && (isLate(s, db.settings.lateHours)
        ? <p className="note warn"><Icon n="alert" size={16} />Otkazivanje se sada računa kao iskorišćen trening</p>
        : <p className="note"><Icon n="clock" size={16} />Besplatno otkazivanje do {fmtWhen(cancelDeadline(s, db.settings.lateHours))}</p>)}
      {s.status === 'planned' && (
        <button className="ghost wide" onClick={() => addCal(s)}><Icon n="cal" size={18} /> Dodaj u kalendar</button>
      )}
      {!group && <button className="ghost wide" onClick={() => { onClose(); nav(`/book?move=${s.id}`) }}>Pomeri</button>}
      <button className="ghost wide" onClick={onCancel}>{group ? 'Odjavi se' : s.status === 'requested' ? 'Povuci zahtev' : 'Otkaži'}</button>
      <button className="textbtn" onClick={onClose}>Zatvori</button>
    </Sheet>
  )
}
