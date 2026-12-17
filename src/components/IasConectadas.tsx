import { useEffect, useState } from 'react'
import type { OAuthGrant } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { Modal } from './ui'

/** Lista as IAs (Claude, Gemini…) que têm acesso à conta e permite cortar o acesso de cada uma. */
export function IasConectadas({ aoFechar }: { aoFechar: () => void }) {
  const [lista, setLista] = useState<OAuthGrant[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)

  async function carregar() {
    const { data, error } = await supabase.auth.oauth.listGrants()
    if (error) { setErro('Não consegui carregar agora. Verifique a internet.'); setLista([]); return }
    setLista(data ?? [])
  }
  useEffect(() => { carregar() }, [])

  async function revogar(id: string) {
    setOcupado(id); setErro(null)
    const { error } = await supabase.auth.oauth.revokeGrant({ clientId: id })
    setOcupado(null)
    if (error) { setErro('Não consegui desconectar. Tente de novo.'); return }
    await carregar()
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo="IAs conectadas">
      <div className="form">
        <p className="sub-claro">Estas IAs podem ver e registrar tudo o que você vê no app, inclusive dados de saúde. Desconectar corta o acesso na hora.</p>
        {lista === null ? <p className="sub-claro">Carregando…</p>
          : lista.length === 0 ? <p className="sub-claro">Nenhuma IA conectada.</p>
          : lista.map((g) => (
            <div key={g.client.id} className="linha-check" style={{ justifyContent: 'space-between' }}>
              <span><b>{g.client.name || 'IA sem nome'}</b><br /><small>desde {new Date(g.granted_at).toLocaleDateString('pt-BR')}</small></span>
              <button className="btn btn-perigo" style={{ width: "auto", flex: "none", padding: "10px 12px" }} disabled={ocupado === g.client.id} onClick={() => revogar(g.client.id)}>
                {ocupado === g.client.id ? '…' : 'Desconectar'}
              </button>
            </div>
          ))}
        {erro && <p className="msg">{erro}</p>}
        <button className="btn" onClick={aoFechar}>Fechar</button>
      </div>
    </Modal>
  )
}
