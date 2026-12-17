import { useState } from 'react'
import { Caixa } from './ui'
import { SITE } from '../lib/projeto'
import { registrarConsentimento } from '../lib/consentimento'
import { sairDaConta } from '../lib/push'
import { ExcluirConta } from './ExcluirConta'

/**
 * Aparece uma vez para quem já tinha conta antes da política de privacidade (e de novo se a
 * versão dos termos mudar). Sem aceitar, não entra: dá para sair ou excluir a conta.
 */
export function ConsentimentoTela({ aoAceitar }: { aoAceitar: () => void }) {
  const [ok, setOk] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [excluir, setExcluir] = useState(false)

  async function aceitar() {
    setOcupado(true); setErro(null)
    try { await registrarConsentimento(); aoAceitar() } catch { setErro('Não consegui salvar. Verifique a internet e tente de novo.') }
    setOcupado(false)
  }

  return (
    <div className="tela-login">
      <Caixa titulo="SEUS DADOS">
        <div className="form">
          <p className="dialogo-claro">O LifeGaming agora tem <a href={`${SITE}privacidade/`} target="_blank" rel="noreferrer">Política de privacidade</a> e <a href={`${SITE}termos/`} target="_blank" rel="noreferrer">Termos de uso</a>.</p>
          <p className="sub-claro">Alguns registros do app são dados de saúde: humor, sono, remédios e doses, água e medidas do corpo. Eles servem só para o app funcionar para você (lembretes, gráficos e pontuação). Não vendemos dados e não mostramos anúncios. Você pode apagar tudo quando quiser em Herói › Excluir minha conta.</p>
          <label className="check-linha">
            <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
            <span>Li e concordo com os termos e autorizo o uso dos meus dados de saúde para essas finalidades.</span>
          </label>
          {erro && <p className="msg">{erro}</p>}
          <button className="btn btn-principal" disabled={!ok || ocupado} onClick={aceitar}>{ocupado ? '...' : '▶ CONTINUAR'}</button>
          <button className="btn" onClick={() => sairDaConta()}>Sair da conta</button>
          <button className="btn btn-link" onClick={() => setExcluir(true)}>Não concordo: excluir minha conta</button>
        </div>
      </Caixa>
      {excluir && <ExcluirConta aoFechar={() => setExcluir(false)} />}
    </div>
  )
}
