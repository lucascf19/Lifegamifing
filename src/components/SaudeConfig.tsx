// v6 etapa 6: ligar/desligar o Health Connect, ver o que veio hoje e mudar a meta de passos.
import { useState } from 'react'
import { useStore } from '../lib/store'
import { isoDia } from '../lib/dates'
import { abrirConfiguracoes, temHealthConnect } from '../lib/healthConnect'
import { HP_POR_FAIXA, FAIXA_PASSOS, PASSOS_LIVRES, XP_META_PASSOS, XP_TREINO, hpDoTreino, hpDosPassos, metaPassos, nomeTreino, treinoPor30, treinosDoDia } from '../lib/saude'
import { Modal } from './ui'

const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

export function SaudeConfig({ aoFechar }: { aoFechar: () => void }) {
  const { heroi, saude, conectarSaude, desligarSaude, sincronizarSaude, salvarConfig } = useStore()
  const [ocupado, setOcupado] = useState(false)
  const c = heroi?.config
  const ligado = !!c?.saude?.ligado
  const [meta, setMeta] = useState(String(metaPassos(c)))
  const hoje = saude.find((s) => s.dia === isoDia())
  const treinos = treinosDoDia(saude, isoDia())
  const por30 = treinoPor30(c)
  const rodar = (f: () => Promise<void>) => async () => { setOcupado(true); try { await f() } finally { setOcupado(false) } }

  return (
    <Modal aberto aoFechar={aoFechar} titulo="❤ HEALTH CONNECT">
      <div className="form">
        <p className="sub-claro" style={{ marginTop: 0 }}>
          Lê do Health Connect (onde o relógio e os apps de treino guardam os dados) os passos, o sono e os treinos.
          Só os resumos do dia vão para a sua conta. Só conta com o Modo RPG ligado.
        </p>
        <ul className="lista-efeitos">
          <li>👟 Passos: até {PASSOS_LIVRES.toLocaleString('pt-BR')} não gastam nada; a cada {FAIXA_PASSOS.toLocaleString('pt-BR')} acima, −{HP_POR_FAIXA} HP. Bater a meta dá +{XP_META_PASSOS} XP.</li>
          <li>🏋 Cada treino vira uma coisa feita: +{XP_TREINO} XP e −{por30} HP a cada 30 min (o resumo da noite ajusta esse número).</li>
          <li>🌙 Sono: o check-in da manhã já vem com os horários do relógio. Como você dormiu, quem diz é você.</li>
        </ul>

        {!temHealthConnect() ? (
          <p className="sub-claro">Funciona só no app Android.</p>
        ) : !ligado ? (
          <button className="btn btn-principal" disabled={ocupado} onClick={rodar(conectarSaude)}>❤ CONECTAR</button>
        ) : (
          <>
            <h3 className="caixa-titulo">Hoje</h3>
            {hoje ? (
              <ul className="lista-efeitos">
                <li>👟 {(hoje.passos ?? 0).toLocaleString('pt-BR')} passos{hpDosPassos(hoje.passos) ? ` (−${hpDosPassos(hoje.passos)} HP)` : ''}</li>
                {hoje.sono_inicio && hoje.sono_fim && <li>🌙 Dormiu {hora(hoje.sono_inicio)} · acordou {hora(hoje.sono_fim)}</li>}
                {treinos.map((t) => <li key={t.id}>🏋 {nomeTreino(t.tipo)} · {t.min} min (−{hpDoTreino(t.min, por30)} HP){t.fonte ? ` · ${t.fonte}` : ''}</li>)}
              </ul>
            ) : <p className="sub-claro">Nada de hoje ainda.</p>}
            {hoje && <small className="sub-claro">Atualizado às {hora(hoje.sincronizado_em)}.</small>}
            <button className="btn" disabled={ocupado} onClick={rodar(() => sincronizarSaude(false))}>🔄 Atualizar agora</button>
            <label>Meta de passos por dia
              <input type="number" inputMode="numeric" min={1000} step={500} value={meta} onChange={(e) => setMeta(e.target.value)}
                onBlur={() => {
                  const n = Math.round(Number(meta))
                  if (c && n >= 1000 && n !== metaPassos(c)) salvarConfig({ ...c, saude: { ligado: true, ...c.saude, meta_passos: n } }, true)
                }} />
            </label>
            <button className="btn" onClick={() => abrirConfiguracoes()}>⚙ Permissões no Health Connect</button>
            <button className="btn btn-link" disabled={ocupado} onClick={rodar(desligarSaude)}>Desligar</button>
          </>
        )}
      </div>
    </Modal>
  )
}
