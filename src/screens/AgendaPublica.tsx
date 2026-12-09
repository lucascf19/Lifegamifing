import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { dataBonita, hora, isoDia, deIsoDia, px } from '../lib/dates'
import { Caixa, Vazio } from '../components/ui'

interface Linha { nome: string; titulo: string | null; inicio: string | null; duracao_min: number | null; local: string | null }

/** Página pública (sem login) da agenda compartilhada. Só leitura. */
export function AgendaPublica({ token }: { token: string }) {
  const [linhas, setLinhas] = useState<Linha[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    supabase.rpc('agenda_publica', { p_token: token }).then(({ data, error }) => {
      if (error) setErro(error.message)
      else setLinhas((data ?? []) as Linha[])
    })
  }, [token])

  if (erro) return <div className="centro"><p className="msg">Não consegui abrir a agenda.<br /><small>{erro}</small></p></div>
  if (!linhas) return <div className="centro"><p className="carregando">CARREGANDO…</p></div>
  if (linhas.length === 0) return <div className="centro"><p className="msg">Este link não existe mais ou foi desativado.</p></div>

  const nome = linhas[0].nome
  const eventos = linhas.filter((l) => l.inicio) as (Linha & { inicio: string })[]
  const dias = new Map<string, typeof eventos>()
  for (const e of eventos) {
    const d = isoDia(new Date(e.inicio))
    dias.set(d, [...(dias.get(d) ?? []), e])
  }
  const hoje = isoDia()

  return (
    <div className="app"><main className="conteudo" style={{ paddingBottom: 32 }}>
      <div className="tela">
        <header className="topo">
          <h1>{px(`AGENDA DE ${nome.toUpperCase()}`)}</h1>
          <p className="sub">Só leitura · próximos 60 dias</p>
        </header>
        {eventos.length === 0 && <Caixa><Vazio>Nenhum compromisso marcado.</Vazio></Caixa>}
        {[...dias.entries()].map(([d, evs]) => (
          <Caixa key={d} titulo={(d === hoje ? 'HOJE · ' : '') + dataBonita(deIsoDia(d)).toUpperCase()}>
            <ul className="linha-tempo">
              {evs.map((e, i) => (
                <li key={i} className={`evento compromisso ${new Date(e.inicio) < new Date() ? 'passou' : ''}`}>
                  <span className="evento-hora">{hora(e.inicio)}</span>
                  <div className="evento-corpo">
                    <strong>{e.titulo}</strong>
                    <small>até {hora(new Date(new Date(e.inicio).getTime() + (e.duracao_min ?? 0) * 60_000))}{e.local ? ` · ${e.local}` : ''}</small>
                  </div>
                </li>
              ))}
            </ul>
          </Caixa>
        ))}
        <p className="versao">Feito com LifeGaming</p>
      </div>
    </main></div>
  )
}
