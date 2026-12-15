import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { dataBonita, hora, isoDia, deIsoDia, px } from '../lib/dates'
import { Caixa, Vazio } from '../components/ui'
import type { FotoDia, ItemFoto, TipoFoto } from '../lib/fotoDia'

interface Linha { nome: string; titulo: string | null; inicio: string | null; duracao_min: number | null; local: string | null }

interface Publico { nome: string; foto: FotoDia | null; foto_em: string | null }

/** Página pública (sem login): o print do dia (v17). Sem a v17 ou sem print salvo, mostra a agenda antiga. */
export function AgendaPublica({ token }: { token: string }) {
  const [pub, setPub] = useState<Publico | null | 'antiga' | 'sem-link'>(null)
  useEffect(() => {
    supabase.rpc('agenda_publica_dia', { p_token: token }).then(({ data, error }) => {
      if (error) setPub('antiga')              // banco ainda sem a v17
      else if (!data) setPub('sem-link')
      else setPub((data as Publico).foto ? data as Publico : 'antiga')
    })
  }, [token])

  if (pub === null) return <div className="centro"><p className="carregando">CARREGANDO…</p></div>
  if (pub === 'sem-link') return <div className="centro"><p className="msg">Este link não existe mais ou foi desativado.</p></div>
  if (pub === 'antiga') return <AgendaAntiga token={token} />
  return <PrintDoDia nome={pub.nome} foto={pub.foto!} />
}

const ICONES: Record<TipoFoto, string> = { evento: '📅', habito: '⚔', tarefa: '📜', lembrete: '🔔', remedio: '💊', conta: '💸' }
const NOMES: Record<TipoFoto, string> = { evento: 'evento', habito: 'hábito', tarefa: 'tarefa', lembrete: 'lembrete', remedio: 'remédio', conta: 'conta a pagar' }
const CLASSE: Record<TipoFoto, string> = { evento: 'compromisso', habito: 'missao', tarefa: '', lembrete: '', remedio: 'missao', conta: '' }

function PrintDoDia({ nome, foto }: { nome: string; foto: FotoDia }) {
  const hoje = isoDia()
  const gerada = new Date(foto.gerada_em)
  const velha = foto.dias[0]?.dia !== hoje
  return (
    <div className="app"><main className="conteudo" style={{ paddingBottom: 32 }}>
      <div className="tela foto-dia">
        <header className="topo">
          <h1>{px(`O DIA DE ${nome.toUpperCase()}`)}</h1>
          <p className="sub">Só leitura · atualizado {isoDia(gerada) === hoje ? 'hoje' : `em ${dataBonita(gerada)}`} às {hora(gerada)}</p>
        </header>
        {velha && <p className="msg foto-velha">⚠ Este print é de {dataBonita(deIsoDia(foto.dias[0].dia))}. {nome} ainda não abriu o app hoje, então o dia de hoje não apareceu.</p>}
        {foto.dias.map((d, n) => {
          const contam = d.itens.filter((i) => i.tipo !== 'lembrete')   // lembrete não se "faz"
          const feitos = contam.filter((i) => i.feito).length
          const rotulo = d.dia === hoje ? 'HOJE · ' : n > 0 ? 'AMANHÃ · ' : ''
          return (
            <Caixa key={d.dia} titulo={`${rotulo}${dataBonita(deIsoDia(d.dia)).toUpperCase()}${contam.length ? ` · ✔ ${feitos}/${contam.length}` : ''}`}>
              {d.itens.length === 0 ? <Vazio>Nada marcado para este dia.</Vazio> : (
                <ul className="linha-tempo">
                  {d.itens.map((i, k) => <ItemDoPrint key={k} i={i} />)}
                </ul>
              )}
            </Caixa>
          )
        })}
        <p className="versao">Feito com LifeGaming</p>
      </div>
    </main></div>
  )
}

function ItemDoPrint({ i }: { i: ItemFoto }) {
  const sub = [i.ate ? `até ${i.ate}` : null, i.detalhe, i.hora ? null : NOMES[i.tipo]].filter(Boolean).join(' · ')
  return (
    <li className={`evento ${CLASSE[i.tipo]} ${i.feito ? 'feito' : ''}`}>
      <span className="evento-hora">{i.hora ?? (i.tipo === 'conta' ? '$' : 'dia')}</span>
      <div className="evento-corpo">
        <strong>{i.feito ? '✔ ' : ICONES[i.tipo] + ' '}{i.titulo}</strong>
        {sub && <small>{sub}</small>}
      </div>
    </li>
  )
}

/** Como era antes da v17: eventos de ontem aos próximos 60 dias. */
function AgendaAntiga({ token }: { token: string }) {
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
