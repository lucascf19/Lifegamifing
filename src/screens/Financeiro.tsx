import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { isoDia } from '../lib/dates'
import type { Conta, ContaMes, ContaParte } from '../lib/types'
import { Caixa, Check, Modal, Vazio } from '../components/ui'
import {
  competenciaDe, dataCurta, diasAtraso, lerValor, motivoAjuste, nomeMes, nomeMesCurto, proximaCompetencia,
  partesDo, proximoDiaUtil, reais, restanteDaDivisao, resumoDoMes, situacao, valorDe, vencimento, visaoDoMes,
} from '../lib/financeiro'

/** Nomes das pessoas (você e a parceria) para "quem pagou". */
function usePessoas() {
  const { userId, heroi, parceria, casalFinanceiro, contaResponsavel } = useStore()
  const casal = casalFinanceiro && parceria?.status === 'aceita' ? parceria : null
  const nome = (p: string | null) =>
    p === userId ? (heroi?.nome ?? 'Você') : p && p === parceria?.outro_id ? parceria.outro_nome : 'Outra pessoa'
  const pessoas = casal ? [userId, casal.outro_id] : [userId]
  return { userId, casal, nome, pessoas, contaResponsavel }
}

/** Aba Financeiro: contas fixas do mês, em três blocos (atrasadas, próximas, pagas). */
export function Financeiro() {
  const { financeiroAtivo, contas, contaMeses, contaTipos, contaPartes, userId, parceria } = useStore()
  const nomeTipo = (c: Conta) => contaTipos.find((t) => t.id === c.tipo_id)?.nome ?? null
  const hoje = isoDia()
  const atual = competenciaDe(hoje)
  const [comp, setComp] = useState(atual)
  const [mesAberto, setMesAberto] = useState<ContaMes | null>(null)
  const [contaEditada, setContaEditada] = useState<Conta | 'nova' | null>(null)
  const [historico, setHistorico] = useState<Conta | null>(null)
  const [resumo, setResumo] = useState(false)
  const [verCadastro, setVerCadastro] = useState(false)
  const [verTipos, setVerTipos] = useState(false)

  const v = useMemo(() => visaoDoMes(contaMeses, contas, comp, hoje, contaPartes), [contaMeses, contas, comp, hoje, contaPartes])
  const meusTipos = contaTipos.filter((t) => t.user_id === userId)

  if (!financeiroAtivo) {
    return (
      <div className="tela">
        <header className="topo"><h1>FINANCEIRO</h1></header>
        <Caixa><p className="dialogo">O banco ainda não tem a atualização do Financeiro (v12). Assim que ela for aplicada, esta aba funciona.</p></Caixa>
      </div>
    )
  }

  const nada = !v.atrasadas.length && !v.proximas.length && !v.pagas.length
  return (
    <div className="tela">
      <header className="topo">
        <h1>FINANCEIRO</h1>
        <button className="btn-topo" onClick={() => setContaEditada('nova')}>+ Conta</button>
      </header>

      <div className="fin-mes" role="group" aria-label="Mês">
        <button className="seta" onClick={() => setComp(proximaCompetencia(comp, -1))} aria-label="Mês anterior">◀</button>
        <strong>{nomeMes(comp)}</strong>
        <button className="seta" onClick={() => setComp(proximaCompetencia(comp, 1))} aria-label="Próximo mês">▶</button>
      </div>
      {comp !== atual && <button className="btn btn-link" onClick={() => setComp(atual)}>↺ Voltar para este mês</button>}

      <div className="fin-totais">
        <div className="fin-total aberto">
          <small>EM ABERTO</small>
          <strong>{v.abertoEstimado ? '≈ ' : ''}{reais(v.totalAberto)}</strong>
          <small>{v.atrasadas.length + v.proximas.length} {v.atrasadas.length + v.proximas.length === 1 ? 'conta' : 'contas'}{v.semValor ? ` · ${v.semValor} sem valor` : ''}</small>
        </div>
        <div className="fin-total pago">
          <small>PAGO</small>
          <strong>{reais(v.totalPago)}</strong>
          <small>{v.pagas.length} {v.pagas.length === 1 ? 'conta' : 'contas'}{v.partesPagas ? ` + ${v.partesPagas} ${v.partesPagas === 1 ? 'parte' : 'partes'}` : ''}{v.pagasSemValor ? ` · ${v.pagasSemValor} sem valor` : ''}</small>
        </div>
      </div>
      <button className="btn fin-resumo" onClick={() => setResumo(true)}>📊 Resumo do mês</button>

      {nada && (
        <Caixa>
          <Vazio>{contas.length ? 'Nenhuma conta neste mês.' : <>Nenhuma conta cadastrada. <button className="btn-inline" onClick={() => setContaEditada('nova')}>Cadastrar a primeira</button></>}</Vazio>
        </Caixa>
      )}
      {v.atrasadas.length > 0 && (
        <Caixa titulo={`🔴 ATRASADAS · ${v.atrasadas.length}`} className="fin-bloco atrasadas">
          <ListaContas meses={v.atrasadas} hoje={hoje} aoAbrir={setMesAberto} mostrarMes={comp} />
        </Caixa>
      )}
      {v.proximas.length > 0 && (
        <Caixa titulo={`🟡 PRÓXIMAS · ${v.proximas.length}`} className="fin-bloco">
          <ListaContas meses={v.proximas} hoje={hoje} aoAbrir={setMesAberto} mostrarMes={comp} />
        </Caixa>
      )}
      {v.pagas.length > 0 && (
        <Caixa titulo={`✅ PAGAS · ${v.pagas.length}`} className="fin-bloco pagas">
          <ListaContas meses={v.pagas} hoje={hoje} aoAbrir={setMesAberto} mostrarMes={comp} />
        </Caixa>
      )}
      <small className="sub-claro">Um toque na caixinha marca como paga (o valor pode ficar para depois). Toque no nome para anotar o valor, mudar a data deste mês ou ver o histórico.</small>

      <Caixa titulo={`MINHAS CONTAS · ${contas.length}`}>
        {!verCadastro ? (
          <button className="btn btn-link" onClick={() => setVerCadastro(true)}>Ver cadastro ▼</button>
        ) : (
          <ul className="lista">
            {contas.map((c) => (
              <li key={c.id} className={`item ${c.ativa ? '' : 'feito'}`}>
                <span className="hora-item">dia {c.dia_vencimento}</span>
                <button className="item-corpo" onClick={() => setContaEditada(c)}>
                  <span className="item-titulo">{c.compartilhada ? '👥 ' : ''}{c.nome}</span>
                  <small>{[c.user_id !== userId ? `de ${parceria?.outro_nome ?? 'parceria'}` : null, nomeTipo(c), c.valor_padrao != null ? reais(c.valor_padrao) : null, c.mes_fim ? `até ${nomeMesCurto(c.mes_fim)}` : null, c.ativa ? null : 'inativa'].filter(Boolean).join(' · ')}</small>
                </button>
                <button className="btn-pular" onClick={() => setHistorico(c)}>Histórico</button>
              </li>
            ))}
          </ul>
        )}
        <button className="btn btn-link" onClick={() => setVerTipos(true)}>🏷 Tipos de conta ({meusTipos.length})</button>
      </Caixa>

      {verTipos && <Tipos aoFechar={() => setVerTipos(false)} />}
      {mesAberto && <MesConta mes={mesAberto} aoFechar={() => setMesAberto(null)} aoHistorico={(c) => { setMesAberto(null); setHistorico(c) }} aoEditar={(c) => { setMesAberto(null); setContaEditada(c) }} />}
      {contaEditada && <ContaForm conta={contaEditada === 'nova' ? null : contaEditada} aoFechar={() => setContaEditada(null)} />}
      {historico && <Historico conta={historico} aoFechar={() => setHistorico(null)} aoAbrir={(m) => { setHistorico(null); setMesAberto(m) }} />}
      {resumo && <Resumo comp={comp} aoFechar={() => setResumo(false)} />}
    </div>
  )
}

/** Lista de contas de um mês. Usada também no Início e no Calendário. */
export function ListaContas({ meses, hoje, aoAbrir, mostrarMes }: { meses: ContaMes[]; hoje: string; aoAbrir: (m: ContaMes) => void; mostrarMes?: string }) {
  const { contas, contaPartes, alternarPagamento } = useStore()
  const porId = new Map(contas.map((c) => [c.id, c]))
  return (
    <ul className="lista">
      {meses.map((m) => {
        const c = porId.get(m.conta_id)
        if (!c) return null
        const ps = partesDo(contaPartes, m.id)
        // Mês dividido: o "pago" vem das partes, então o toque abre o mês.
        return <LinhaConta key={m.id} mes={m} conta={c} partes={ps} hoje={hoje} aoAbrir={() => aoAbrir(m)}
          aoPagar={() => (ps.length ? aoAbrir(m) : alternarPagamento(m.id))} mostrarMes={mostrarMes} />
      })}
    </ul>
  )
}

export function LinhaConta({ mes: m, conta: c, partes = [], hoje, aoAbrir, aoPagar, mostrarMes }: { mes: ContaMes; conta: Conta; partes?: ContaParte[]; hoje: string; aoAbrir: () => void; aoPagar: () => void; mostrarMes?: string }) {
  const { nome, casal } = usePessoas()
  const s = situacao(m, hoje)
  const venc = vencimento(m)
  const mudou = venc !== m.vencimento_original
  const atraso = diasAtraso(m, hoje)
  const val = valorDe(m, c, partes)
  const partesTxt = partes.map((p) => `${nome(p.pessoa)} ${p.valor != null ? reais(p.valor) : '—'}${p.pago_em ? ' ✔' : ''}`).join(' + ')
  const quemPagou = s === 'paga' && !partes.length && m.pago_por && casal && c.compartilhada ? ` por ${nome(m.pago_por)}` : ''
  const quemPaga = s !== 'paga' && !partes.length && casal && c.compartilhada && c.responsavel ? `👤 ${nome(c.responsavel)} paga` : null
  const detalhes = [
    quemPaga,
    partesTxt || null,
    mudou ? `${dataCurta(m.vencimento_original)}${m.vencimento_manual ? ' (mudada à mão)' : ` (${motivoAjuste(m.vencimento_original)})`} → ${dataCurta(venc)}` : null,
    mostrarMes !== undefined && m.competencia !== mostrarMes ? `de ${nomeMesCurto(m.competencia)}` : null,
    s === 'atrasada' ? `⚠ ${atraso} ${atraso === 1 ? 'dia' : 'dias'} de atraso` : null,
    s === 'hoje' ? '⏰ vence hoje' : null,
    s === 'paga' ? `paga em ${dataCurta(m.pago_em!)}${quemPagou}${atraso ? ` · ${atraso} ${atraso === 1 ? 'dia' : 'dias'} de atraso` : ''}` : null,
  ].filter(Boolean).join(' · ')
  return (
    <li className={`item conta-linha ${s}`}>
      <span className="hora-item">{dataCurta(venc)}</span>
      <button className="item-corpo" onClick={aoAbrir}>
        <span className="item-titulo">{c.compartilhada ? '👥' : '💰'} {c.nome} <span className="conta-valor">{s === 'paga' && val.valor == null ? '— anotar' : val.valor == null ? '—' : `${val.estimado ? '≈ ' : ''}${reais(val.valor)}`}</span></span>
        {detalhes && <small>{detalhes}</small>}
      </button>
      <Check marcado={s === 'paga' || (partes.length > 0 && partes.every((p) => p.pago_em))} rotulo={s === 'paga' ? `Desmarcar pagamento de ${c.nome}` : `Marcar ${c.nome} como paga`} aoClicar={aoPagar} />
    </li>
  )
}

type LinhaParte = { pessoa: string; valor: string; pago: boolean; pago_em: string }

/**
 * Um mês de uma conta: valor, pagamento e data só deste mês.
 * Conta compartilhada: escolhe quem pagou, ou divide o mês (Lucas 1000 + Irene 1500).
 */
export function MesConta({ mes, aoFechar, aoHistorico, aoEditar }: { mes: ContaMes; aoFechar: () => void; aoHistorico?: (c: Conta) => void; aoEditar?: (c: Conta) => void }) {
  const { contas, contaMeses, contaPartes, salvarMesConta } = useStore()
  const { userId, casal, nome, pessoas } = usePessoas()
  const m = contaMeses.find((x) => x.id === mes.id) ?? mes
  const c = contas.find((x) => x.id === m.conta_id)
  const partesAntes = partesDo(contaPartes, m.id)
  const hoje = isoDia()
  const [valor, setValor] = useState(m.valor != null ? String(m.valor).replace('.', ',') : '')
  const [pago, setPago] = useState(!!m.pago_em)
  const [pagoEm, setPagoEm] = useState(m.pago_em ?? hoje)
  const [pagoPor, setPagoPor] = useState(m.pago_por ?? (c?.compartilhada ? c.responsavel : null) ?? userId)
  const [dataManual, setDataManual] = useState(m.vencimento_manual ?? '')
  const [dividir, setDividir] = useState(partesAntes.length > 0)
  const [linhas, setLinhas] = useState<LinhaParte[]>(() => pessoas.map((pessoa) => {
    const p = partesAntes.find((x) => x.pessoa === pessoa)
    return { pessoa, valor: p?.valor != null ? String(p.valor).replace('.', ',') : '', pago: !!p?.pago_em, pago_em: p?.pago_em ?? hoje }
  }))
  // Última parte digitada à mão: a outra recebe o restante do total.
  const [ultima, setUltima] = useState<number | null>(null)
  const [ocupado, setOcupado] = useState(false)
  if (!c) return null
  const compartilhada = !!casal && c.compartilhada
  const automatica = proximoDiaUtil(m.vencimento_original)
  const valorLido = lerValor(valor)
  const valorInvalido = valor.trim() !== '' && valorLido == null
  const partesInvalidas = dividir && linhas.some((l) => l.valor.trim() !== '' && lerValor(l.valor) == null)
  const usadas = linhas.filter((l) => l.valor.trim() !== '' || l.pago)
  const somaPartes = usadas.reduce((t, l) => t + (lerValor(l.valor) ?? 0), 0)
  const mudar = (i: number, x: Partial<LinhaParte>) => setLinhas((ls) => ls.map((l, k) => (k === i ? { ...l, ...x } : l)))
  const totalDivisao = (texto: string) => lerValor(texto) ?? c.valor_padrao
  /** Com 2 pessoas, preenche a outra com total − a parte da pessoa i. */
  const completar = (ls: LinhaParte[], i: number, total: number | null): LinhaParte[] => {
    if (ls.length !== 2) return ls
    const resto = restanteDaDivisao(total, lerValor(ls[i].valor))
    if (resto == null) return ls
    return ls.map((l, k) => (k === i ? l : { ...l, valor: resto.toFixed(2).replace('.', ',') }))
  }
  const mudarParte = (i: number, texto: string) => {
    setUltima(i)
    setLinhas((ls) => completar(ls.map((l, k) => (k === i ? { ...l, valor: texto } : l)), i, totalDivisao(valor)))
  }
  const mudarTotal = (texto: string) => {
    setValor(texto)
    if (dividir && ultima != null) setLinhas((ls) => completar(ls, ultima, totalDivisao(texto)))
  }

  async function salvar() {
    setOcupado(true)
    try {
      const campos = {
        valor: valorLido,
        pago_em: pago ? pagoEm : null,
        ...(compartilhada && pago ? { pago_por: pagoPor } : {}),
        vencimento_manual: dataManual && dataManual !== automatica ? dataManual : null,
      }
      const partes = compartilhada
        ? (dividir ? usadas.map((l) => ({ pessoa: l.pessoa, valor: lerValor(l.valor), pago_em: l.pago ? l.pago_em : null })) : [])
        : undefined
      await salvarMesConta(m.id, campos, partes)
      aoFechar()
    } finally { setOcupado(false) }
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo={`${c.nome.toUpperCase()} · ${nomeMesCurto(m.competencia).toUpperCase()}`}>
      <div className="form">
        {compartilhada && <small className="aviso-casal">👥 Conta compartilhada: {casal!.outro_nome} também vê e pode mudar este mês.</small>}
        <label>Valor deste mês{dividir ? ' (vazio = soma das partes)' : ''}
          <input inputMode="decimal" value={valor} onChange={(e) => mudarTotal(e.target.value)} placeholder={c.valor_padrao != null ? `padrão: ${reais(c.valor_padrao)}` : 'Ex.: 152,30'} autoFocus />
        </label>
        {valorInvalido && <small className="erro">Valor inválido.</small>}

        {compartilhada && (
          <div className="segmentos">
            <button type="button" className={!dividir ? 'on' : ''} onClick={() => setDividir(false)}>Uma pessoa paga</button>
            <button type="button" className={dividir ? 'on' : ''} onClick={() => setDividir(true)}>➗ Dividir</button>
          </div>
        )}

        {dividir && compartilhada ? (
          <div className="partes">
            {linhas.map((l, i) => (
              <div key={l.pessoa} className="parte">
                <strong>{nome(l.pessoa)}</strong>
                <input inputMode="decimal" value={l.valor} onChange={(e) => mudarParte(i, e.target.value)} placeholder="valor" aria-label={`Parte de ${nome(l.pessoa)}`} />
                <label className="check-linha"><input type="checkbox" checked={l.pago} onChange={(e) => mudar(i, { pago: e.target.checked })} />pagou</label>
                {l.pago && <input type="date" value={l.pago_em} max={hoje} onChange={(e) => mudar(i, { pago_em: e.target.value })} aria-label={`Data em que ${nome(l.pessoa)} pagou`} />}
              </div>
            ))}
            {partesInvalidas && <small className="erro">Algum valor das partes está inválido.</small>}
            <small>
              Soma: {reais(somaPartes)}{valorLido != null && Math.abs(valorLido - somaPartes) > 0.009 ? ` · ⚠ diferente do valor do mês (${reais(valorLido)})` : ''}.
              {linhas.length === 2 ? (totalDivisao(valor) != null ? 'Digite o valor de uma pessoa e o restante vai para a outra. ' : 'Anote o valor deste mês para o restante ir sozinho para a outra pessoa. ') : ''}Dá para preencher antes de pagar. O mês fica pago quando todas as partes estiverem pagas. Quem fica sem valor e sem "pagou" não entra.
            </small>
          </div>
        ) : (
          <>
            <label className="check-linha">
              <input type="checkbox" checked={pago} onChange={(e) => setPago(e.target.checked)} />
              Paga
            </label>
            {pago && compartilhada && (
              <div className="campo">
                <span>Quem pagou</span>
                <div className="pilulas">
                  {pessoas.map((p) => <button key={p} type="button" className={`pilula ${pagoPor === p ? 'on' : ''}`} onClick={() => setPagoPor(p)}>{nome(p)}</button>)}
                </div>
              </div>
            )}
            {pago && <label>Data do pagamento<input type="date" value={pagoEm} max={hoje} onChange={(e) => setPagoEm(e.target.value)} /></label>}
          </>
        )}

        <label>Vencimento deste mês
          <input type="date" value={dataManual || automatica} onChange={(e) => setDataManual(e.target.value)} />
        </label>
        <small>
          Cadastrado: dia {dataCurta(m.vencimento_original)}
          {automatica !== m.vencimento_original ? ` · cai em ${motivoAjuste(m.vencimento_original)}, vale ${dataCurta(automatica)}` : ''}
          {dataManual && dataManual !== automatica ? <> · <button className="btn-inline" onClick={() => setDataManual('')}>voltar para a automática</button></> : ''}
          . A mudança vale só para este mês.
        </small>
        <button className="btn btn-principal" disabled={ocupado || valorInvalido || partesInvalidas} onClick={salvar}>▶ SALVAR</button>
        <div className="linha">
          {aoHistorico && <button className="btn" onClick={() => aoHistorico(c)}>📜 Histórico</button>}
          {aoEditar && <button className="btn" onClick={() => aoEditar(c)}>✎ Cadastro</button>}
        </div>
      </div>
    </Modal>
  )
}

const mesInput = (comp: string | null) => (comp ? comp.slice(0, 7) : '')
const deMesInput = (v: string) => (v ? `${v}-01` : null)

function ContaForm({ conta, aoFechar }: { conta: Conta | null; aoFechar: () => void }) {
  const { contaTipos: todosTipos, salvarConta, apagarConta, salvarTipoConta } = useStore()
  const { userId, casal, nome: nomePessoa, contaResponsavel } = usePessoas()
  const doOutro = !!conta && conta.user_id !== userId
  // Quem paga: o dono da conta (responsavel = null) ou a outra pessoa da parceria.
  const dono = conta?.user_id ?? userId
  const outra = casal ? (dono === userId ? casal.outro_id : userId) : null
  const [responsavel, setResponsavel] = useState<string | null>(conta?.responsavel ?? null)
  const contaTipos = todosTipos.filter((t) => t.user_id === userId)
  const [compartilhada, setCompartilhada] = useState(conta?.compartilhada ?? false)
  const [nome, setNome] = useState(conta?.nome ?? '')
  const [tipo, setTipo] = useState<string | null>(conta ? conta.tipo_id : contaTipos[0]?.id ?? null)
  const [novoTipo, setNovoTipo] = useState<string | null>(null)
  const [dia, setDia] = useState(String(conta?.dia_vencimento ?? ''))
  const [valor, setValor] = useState(conta?.valor_padrao != null ? String(conta.valor_padrao).replace('.', ',') : '')
  const [inicio, setInicio] = useState(mesInput(conta?.mes_inicio ?? competenciaDe(isoDia())))
  const [temFim, setTemFim] = useState(!!conta?.mes_fim)
  const [fim, setFim] = useState(mesInput(conta?.mes_fim ?? null))
  const [ativa, setAtiva] = useState(conta?.ativa ?? true)
  const [notas, setNotas] = useState(conta?.notas ?? '')
  const [ocupado, setOcupado] = useState(false)
  const diaN = Number(dia)
  const diaOk = Number.isInteger(diaN) && diaN >= 1 && diaN <= 31
  const valorLido = lerValor(valor)
  const fimOk = !temFim || (!!fim && fim >= inicio)
  const ok = nome.trim() && diaOk && !!inicio && fimOk && !(valor.trim() && valorLido == null)

  async function salvar() {
    if (!ok) return
    setOcupado(true)
    try {
      let tipoId = tipo
      if (novoTipo?.trim()) tipoId = await salvarTipoConta(novoTipo)
      await salvarConta({
        id: conta?.id, nome, tipo_id: tipoId, dia_vencimento: diaN, ...(doOutro ? {} : { compartilhada }), valor_padrao: valorLido, ativa, notas,
        ...(contaResponsavel ? { responsavel: (doOutro || compartilhada) ? responsavel : null } : {}),
        mes_inicio: deMesInput(inicio)!, mes_fim: temFim ? deMesInput(fim) : null,
      })
      aoFechar()
    } finally { setOcupado(false) }
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo={conta ? 'EDITAR CONTA' : 'NOVA CONTA'}>
      <div className="form">
        {doOutro && <small className="aviso-casal">👥 Conta de {casal?.outro_nome ?? 'parceria'}, compartilhada com você. Você pode ajustar; só quem criou pode apagar ou deixar de compartilhar.</small>}
        {!doOutro && casal && (
          <label className="check-linha">
            <input type="checkbox" checked={compartilhada} onChange={(e) => { setCompartilhada(e.target.checked); if (!e.target.checked) setResponsavel(null) }} />
            👥 Compartilhar com {casal.outro_nome} (os dois veem, editam e marcam quem pagou)
          </label>
        )}
        {casal && contaResponsavel && outra && (
          <div className="campo">
            <span>Quem paga</span>
            <div className="pilulas">
              {[dono, outra].map((p) => (
                <button key={p} type="button" className={`pilula ${(responsavel ?? dono) === p ? 'on' : ''}`}
                  onClick={() => { setResponsavel(p === dono ? null : p); if (p !== dono && !doOutro) setCompartilhada(true) }}>
                  {nomePessoa(p)}
                </button>
              ))}
            </div>
            {responsavel && <small>Fica compartilhada para {nomePessoa(responsavel)} ver. Ao marcar como paga, já vem com {nomePessoa(responsavel)}; dá para trocar ou dividir naquele mês.</small>}
          </div>
        )}
        <label>Nome<input autoFocus={!conta} maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Água" /></label>
        {doOutro ? (
          <small>Tipo: {todosTipos.find((t) => t.id === conta!.tipo_id)?.nome ?? 'sem tipo'} (é escolhido por quem criou)</small>
        ) : <div className="campo">
          <span>Tipo</span>
          <div className="pilulas">
            {contaTipos.map((t) => (
              <button key={t.id} type="button" className={`pilula ${tipo === t.id && novoTipo === null ? 'on' : ''}`} onClick={() => { setTipo(t.id); setNovoTipo(null) }}>{t.nome}</button>
            ))}
            <button type="button" className={`pilula ${novoTipo !== null ? 'on' : ''}`} onClick={() => setNovoTipo('')}>+ Novo tipo</button>
          </div>
          {novoTipo !== null && <input maxLength={30} value={novoTipo} onChange={(e) => setNovoTipo(e.target.value)} placeholder="Ex.: Seguro" />}
        </div>}
        <label>Dia do vencimento
          <input inputMode="numeric" value={dia} onChange={(e) => setDia(e.target.value.replace(/\D/g, '').slice(0, 2))} placeholder="1 a 31" />
        </label>
        <small>Se cair em fim de semana ou feriado bancário, o app mostra o próximo dia útil. Dia 31 em mês curto vira o último dia do mês.</small>
        <label>Valor de costume (opcional)
          <input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="Usado como estimativa até você anotar o do mês" />
        </label>
        <label>Primeiro mês<input type="month" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
        <label className="check-linha">
          <input type="checkbox" checked={temFim} onChange={(e) => setTemFim(e.target.checked)} />
          Tem último mês (ex.: cartão cancelado)
        </label>
        {temFim && <label>Último mês<input type="month" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} /></label>}
        <label className="check-linha">
          <input type="checkbox" checked={ativa} onChange={(e) => setAtiva(e.target.checked)} />
          Ativa (inativa não cria meses novos; o histórico fica)
        </label>
        <label>Notas (opcional)<textarea rows={2} maxLength={500} value={notas} onChange={(e) => setNotas(e.target.value)} /></label>
        <button className="btn btn-principal" disabled={!ok || ocupado} onClick={salvar}>▶ SALVAR</button>
        {conta && !doOutro && (
          <button className="btn btn-perigo" onClick={async () => {
            if (confirm(`Apagar "${conta.nome}" e TODO o histórico dela? Para só parar de aparecer, desmarque "Ativa".`)) { await apagarConta(conta.id); aoFechar() }
          }}>Apagar conta</button>
        )}
      </div>
    </Modal>
  )
}

/** Renomear e apagar tipos. Apagar não apaga contas: elas ficam sem tipo. */
function Tipos({ aoFechar }: { aoFechar: () => void }) {
  const { contaTipos: todos, contas, userId, renomearTipoConta, apagarTipoConta, salvarTipoConta } = useStore()
  const contaTipos = todos.filter((t) => t.user_id === userId)
  const [editando, setEditando] = useState<string | null>(null)
  const [nome, setNome] = useState('')
  const [novo, setNovo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const rodar = async (fn: () => Promise<unknown>) => { setOcupado(true); try { await fn() } catch { /* aviso já mostrado */ } finally { setOcupado(false) } }
  return (
    <Modal aberto aoFechar={aoFechar} titulo="TIPOS DE CONTA">
      <ul className="lista">
        {contaTipos.map((t) => {
          const qtd = contas.filter((c) => c.tipo_id === t.id).length
          return (
            <li key={t.id} className="item">
              {editando === t.id ? (
                <>
                  <input className="input-tipo" autoFocus maxLength={30} value={nome} onChange={(e) => setNome(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && nome.trim() && rodar(async () => { await renomearTipoConta(t.id, nome); setEditando(null) })} />
                  <button className="btn-pular" disabled={!nome.trim() || ocupado} onClick={() => rodar(async () => { await renomearTipoConta(t.id, nome); setEditando(null) })}>Salvar</button>
                  <button className="btn-pular" onClick={() => setEditando(null)}>✕</button>
                </>
              ) : (
                <>
                  <span className="item-titulo">{t.nome} <small>· {qtd} {qtd === 1 ? 'conta' : 'contas'}</small></span>
                  <button className="btn-pular" onClick={() => { setEditando(t.id); setNome(t.nome) }}>Renomear</button>
                  <button className="btn-pular" disabled={ocupado} onClick={() => {
                    if (confirm(qtd ? `Apagar o tipo "${t.nome}"? ${qtd} ${qtd === 1 ? 'conta fica' : 'contas ficam'} sem tipo (nada é apagado).` : `Apagar o tipo "${t.nome}"?`)) rodar(() => apagarTipoConta(t.id))
                  }}>Apagar</button>
                </>
              )}
            </li>
          )
        })}
      </ul>
      <div className="form">
        <label>Novo tipo
          <input maxLength={30} value={novo} onChange={(e) => setNovo(e.target.value)} placeholder="Ex.: Seguro" />
        </label>
        <button className="btn btn-principal" disabled={!novo.trim() || ocupado} onClick={() => rodar(async () => { await salvarTipoConta(novo); setNovo(''); })}>+ ADICIONAR</button>
      </div>
    </Modal>
  )
}

function Historico({ conta, aoFechar, aoAbrir }: { conta: Conta; aoFechar: () => void; aoAbrir: (m: ContaMes) => void }) {
  const { contaMeses, contaPartes } = useStore()
  const { nome } = usePessoas()
  const hoje = isoDia()
  const meses = contaMeses.filter((m) => m.conta_id === conta.id).sort((a, b) => b.competencia.localeCompare(a.competencia))
  const valorMes = (m: ContaMes) => { const v = valorDe(m, undefined, contaPartes); return v.valor }
  const pagos = meses.filter((m) => m.pago_em && valorMes(m) != null)
  const media = pagos.length ? pagos.reduce((s, m) => s + valorMes(m)!, 0) / pagos.length : null
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`HISTÓRICO · ${conta.nome.toUpperCase()}`}>
      {media != null && <p className="sub-claro">Média paga: {reais(Math.round(media * 100) / 100)} ({pagos.length} {pagos.length === 1 ? 'mês' : 'meses'})</p>}
      {meses.length === 0 ? <Vazio>Nenhum mês ainda.</Vazio> : (
        <ul className="lista">
          {meses.map((m) => {
            const s = situacao(m, hoje)
            const at = diasAtraso(m, hoje)
            return (
              <li key={m.id} className={`item conta-linha ${s}`}>
                <span className="hora-item">{nomeMesCurto(m.competencia)}</span>
                <button className="item-corpo" onClick={() => aoAbrir(m)}>
                  <span className="item-titulo">{valorMes(m) != null ? reais(valorMes(m)!) : '—'}</span>
                  <small>
                    {s === 'paga' ? `✅ paga em ${dataCurta(m.pago_em!)}${at ? ` (${at}d de atraso)` : ''}${m.pago_por && conta.compartilhada ? ` · ${nome(m.pago_por)}` : ''}${partesDo(contaPartes, m.id).length ? ' · ' + partesDo(contaPartes, m.id).map((p) => `${nome(p.pessoa)} ${p.valor != null ? reais(p.valor) : '—'}`).join(' + ') : ''}`
                      : s === 'atrasada' ? `🔴 atrasada ${at}d` : s === 'hoje' ? '⏰ vence hoje' : `🟡 vence ${dataCurta(vencimento(m))}`}
                  </small>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Modal>
  )
}

function Resumo({ comp, aoFechar }: { comp: string; aoFechar: () => void }) {
  const { contas, contaMeses, contaPartes, contaTipos } = useStore()
  const { nome } = usePessoas()
  const r = resumoDoMes(contaMeses, comp, contas, contaPartes)
  const porId = new Map(contas.map((c) => [c.id, c]))
  const nomeTipo = (t: string | null) => contaTipos.find((x) => x.id === t)?.nome ?? 'Sem tipo'
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`RESUMO · ${nomeMes(comp).toUpperCase()}`}>
      {r.pagamentos.length === 0 ? <Vazio>Nenhum pagamento neste mês.</Vazio> : (
        <>
          <div className="fin-totais">
            <div className="fin-total pago">
              <small>TOTAL PAGO</small>
              <strong>{reais(r.total)}</strong>
              <small>{r.contasPagas.length} {r.contasPagas.length === 1 ? 'conta paga' : 'contas pagas'}{r.pagasComAtraso ? ` · ${r.pagasComAtraso} com atraso` : ''}</small>
            </div>
          </div>
          <h3 className="fin-sub">Quem pagou</h3>
          <ul className="lista">
            {r.porPessoa.map((p) => (
              <li key={String(p.pessoa)} className="item resumo-pessoa">
                <span className="item-corpo">
                  <span className="item-titulo">{nome(p.pessoa)} <span className="conta-valor">{reais(p.total)}</span></span>
                  <small>{p.porTipo.map((t) => `${nomeTipo(t.tipo)} ${reais(t.total)}`).join(' · ')}</small>
                </span>
              </li>
            ))}
          </ul>
          <h3 className="fin-sub">Pagamentos</h3>
          <ul className="lista">
            {r.contasPagas.map((p) => (
              <li key={p.mes.id} className="item">
                <span className="hora-item">{dataCurta(p.pago_em)}</span>
                <span className="item-corpo">
                  <span className="item-titulo">{porId.get(p.mes.conta_id)?.nome}</span>
                  <small>
                    {p.pessoas.length > 1 ? 'pago por ' : ''}{p.pessoas.map(nome).join(' + ')}
                    {p.partes.length > 1 ? ' · ' + p.partes.map((x) => `${nome(x.pessoa)} ${x.valor == null ? '—' : reais(x.valor)}`).join(' · ') : ''}
                    {p.parcial ? ' · falta parte' : ''}
                  </small>
                </span>
                <span className="conta-valor">{p.valor == null ? '— anotar' : reais(p.valor)}</span>
              </li>
            ))}
          </ul>
          {r.semValor > 0 && <small className="sub-claro">{r.semValor} {r.semValor === 1 ? 'pagamento está' : 'pagamentos estão'} sem valor anotado (fora do total).</small>}
        </>
      )}
    </Modal>
  )
}
