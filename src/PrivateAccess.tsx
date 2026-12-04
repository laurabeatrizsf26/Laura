import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { SUPABASE_URL, supabase } from './lib/supabase';

const username = 'laura.ferreira';
const owner = '0a8fe66b-1daa-411c-adcb-e055e8d3c733';
const email = 'laura.ferreira@laurea-stud.netlify.app';
const field = 'mt-1 block w-full rounded-xl border border-[#D9CBD5] bg-white px-3 py-2';
const primary = 'rounded-full bg-[#3B323A] px-5 py-2.5 font-semibold text-white disabled:opacity-50';
type Mode = 'login' | 'reset' | 'configure';

export function PrivateAccess({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode>('login');
  const [question, setQuestion] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const signedIn = session?.user.id === owner;

  useEffect(() => {
    if (!supabase) {
      setReady(true);
      return;
    }
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function recover(payload: object, authenticated = false) {
    const response = await fetch(new URL('/functions/v1/laurea-recovery', SUPABASE_URL), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authenticated && session ? { Authorization: `Bearer ${session.access_token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'A recuperação está indisponível.');
    return result;
  }

  async function openReset() {
    setMode('reset');
    setMessage('');
    setQuestion('');
    setBusy(true);
    try {
      const result = await recover({ action: 'question' });
      setQuestion(result.question);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'A recuperação está indisponível.');
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !supabase) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const password = String(values.get('password') ?? '');
    const answer = String(values.get('answer') ?? '');
    setBusy(true);
    setMessage('');
    try {
      if (mode === 'login') {
        if (String(values.get('username')).trim().toLowerCase() !== username) {
          throw new Error('Usuário ou senha incorretos.');
        }
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error || data.user?.id !== owner) throw new Error('Usuário ou senha incorretos.');
      } else if (mode === 'reset') {
        if (password !== values.get('confirm')) throw new Error('As senhas precisam ser iguais.');
        await recover({ action: 'reset', answer, password });
        setMode('login');
        setMessage('Senha redefinida. Entre com a nova senha.');
      } else {
        await recover({ action: 'configure', question: values.get('question'), answer }, true);
        setMode('login');
      }
      form.reset();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  if (signedIn && mode !== 'configure') {
    return <>
      {children}
      <aside aria-label="Conta do Läurea" className="mx-auto flex max-w-6xl justify-end gap-4 px-4 pb-6 text-sm">
        <button type="button" className="underline" onClick={() => { setMessage(''); setMode('configure'); }}>
          Pergunta de recuperação
        </button>
        <button type="button" className="underline" onClick={async () => {
          const result = await supabase?.auth.signOut({ scope: 'local' });
          if (!result?.error) { setSession(null); setMessage(''); setMode('login'); }
        }}>Sair</button>
      </aside>
    </>;
  }

  const configuring = signedIn && mode === 'configure';
  return <main className="flex min-h-screen items-center justify-center bg-[#FFFDFB] p-5 text-[#3B323A]">
    <section className="w-full max-w-md rounded-3xl border border-[#F3EAEF] bg-white p-7 shadow-sm">
      <p className="font-editorial text-xl">Läurea<span className="text-[#EC4899]">.</span></p>
      <h1 className="my-4 font-editorial text-3xl">
        {configuring ? 'Pergunta de recuperação' : mode === 'reset' ? 'Redefinir senha' : 'Entrar no seu caderno'}
      </h1>
      {!ready ? <p role="status">Carregando…</p> : !supabase ? <p role="alert">O acesso está temporariamente indisponível.</p> :
        <form key={mode} onSubmit={submit} className="space-y-4">
          {mode === 'login' && <>
            <label className="block">Usuário
              <input className={field} name="username" autoComplete="username" autoCapitalize="none" required />
            </label>
            <label className="block">Senha
              <input className={field} name="password" type="password" autoComplete="current-password" required />
            </label>
          </>}
          {configuring && <label className="block">Pergunta
            <input className={field} name="question" minLength={8} maxLength={200} placeholder="Qual é o nome do meu pet?" required />
          </label>}
          {mode === 'reset' && question && <p className="font-semibold">{question}</p>}
          {(configuring || (mode === 'reset' && question)) && <label className="block">Resposta secreta
            <input className={field} name="answer" type="password" autoComplete="off" minLength={16} maxLength={256} required />
            {configuring && <span className="mt-1 block text-sm">Use uma frase secreta de pelo menos 16 caracteres.</span>}
          </label>}
          {mode === 'reset' && question && <>
            <label className="block">Nova senha
              <input className={field} name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required />
            </label>
            <label className="block">Confirme a nova senha
              <input className={field} name="confirm" type="password" autoComplete="new-password" required />
            </label>
          </>}
          {message && <p role="status" className="text-sm">{message}</p>}
          {busy && <p role="status" className="text-sm">Aguarde…</p>}
          {(mode !== 'reset' || question) && <button type="submit" disabled={busy} className={primary}>
            {configuring ? 'Salvar pergunta' : mode === 'reset' ? 'Redefinir senha' : 'Entrar'}
          </button>}
          <button type="button" disabled={busy} className="block text-sm underline" onClick={mode === 'login'
            ? openReset : () => { setMessage(''); setMode('login'); }}>
            {mode === 'login' ? 'Esqueci minha senha' : configuring ? 'Voltar ao caderno' : 'Voltar ao login'}
          </button>
        </form>}
    </section>
  </main>;
}
