import { useState } from 'react'
import { supabase } from '../supabase'

export default function RemoteLogin() {
  const sb = supabase!
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [role, setRole] = useState<'client' | 'trainer'>('client')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const redirect = location.href.split('#')[0]

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setMsg('')
    try {
      if (mode === 'in') {
        const { error } = await sb.auth.signInWithPassword({ email, password })
        if (error) setMsg(error.message === 'Invalid login credentials' ? 'Pogrešan mejl ili lozinka.' : error.message)
      } else if (mode === 'up') {
        const { data, error } = await sb.auth.signUp({ email, password, options: { data: { role, name }, emailRedirectTo: redirect } })
        if (error) setMsg(error.message)
        else if (!data.session) setMsg('Poslali smo ti mejl. Klikni na link u njemu da potvrdiš nalog, pa se prijavi.')
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: redirect })
        setMsg(error ? error.message : 'Ako nalog postoji, poslali smo link za novu lozinku.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <main>
      <h2>{mode === 'in' ? 'Prijava' : mode === 'up' ? 'Novi nalog' : 'Zaboravljena lozinka'}</h2>
      <form onSubmit={submit} className="card">
        {mode === 'up' && (
          <>
            <div className="chips">
              <button type="button" className={role === 'client' ? '' : 'ghost'} onClick={() => setRole('client')}>Ja sam klijent</button>
              <button type="button" className={role === 'trainer' ? '' : 'ghost'} onClick={() => setRole('trainer')}>Ja sam trener</button>
            </div>
            {role === 'client' && <p className="muted small">Registruj se istim mejlom koji je tvoj trener upisao u FitPro.</p>}
            <input placeholder="Ime i prezime" value={name} onChange={e => setName(e.target.value)} required />
          </>
        )}
        <input type="email" autoComplete="email" placeholder="Mejl" value={email} onChange={e => setEmail(e.target.value)} required />
        {mode !== 'reset' && (
          <input type="password" autoComplete={mode === 'up' ? 'new-password' : 'current-password'} minLength={6}
            placeholder="Lozinka (najmanje 6 znakova)" value={password} onChange={e => setPassword(e.target.value)} required />
        )}
        {msg && <p className="muted">{msg}</p>}
        <button disabled={busy}>{busy ? '…' : mode === 'in' ? 'Prijavi se' : mode === 'up' ? 'Napravi nalog' : 'Pošalji link'}</button>
      </form>
      <p className="muted">
        {mode === 'in'
          ? <><a href="#/" onClick={e => { e.preventDefault(); setMode('up'); setMsg('') }}>Napravi nalog</a> · <a href="#/" onClick={e => { e.preventDefault(); setMode('reset'); setMsg('') }}>Zaboravljena lozinka</a></>
          : <a href="#/" onClick={e => { e.preventDefault(); setMode('in'); setMsg('') }}>Već imam nalog</a>}
      </p>
    </main>
  )
}
