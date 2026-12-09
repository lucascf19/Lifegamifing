package com.lifegaming.app.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.widget.RemoteViews;
import android.widget.Toast;

import com.lifegaming.app.R;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Locale;
import java.util.concurrent.Executors;

/** Widget "Rotinas de hoje": as mesmas barras e botões da tela inicial. */
public class RotinasWidget extends AppWidgetProvider {
    static final String ACAO = "com.lifegaming.app.ROTINA";
    /** Rotinas resolvidas direto pelo widget (sem abrir o app). */
    static final String NATIVAS = "agua,remedios,refeicao,higiene";

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        desenharTodos(c, m, ids);
    }

    static void desenharTodos(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, montar(c));
    }

    /** Se o dia virou desde que o app salvou, zera o progresso do dia. */
    static JSONObject snapDoDia(Context c) {
        JSONObject s = LG.snapshot(c);
        if (s == null) return null;
        try {
            if (!LG.hoje().equals(s.optString("hoje"))) {
                JSONArray r = LG.arr(s, "rotinas");
                for (int i = 0; i < r.length(); i++) {
                    JSONObject x = r.getJSONObject(i);
                    if (!x.optString("id").equals("sono")) { x.put("valor", 0); x.put("texto", textoDe(x, 0)); }
                }
                s.put("dosesPend", LG.arr(s, "dosesAmanha"));
                s.put("refeicoesPend", LG.arr(s, "refeicoesTodas"));
                s.put("higienePend", LG.arr(s, "higieneTodas"));
                s.put("hoje", LG.hoje());
                s.put("dosesAmanha", new JSONArray());
                LG.salvarSnapshot(c, s);
            }
        } catch (Exception ignored) {}
        return s;
    }

    static String textoDe(JSONObject x, int valor) {
        String id = x.optString("id");
        int max = x.optInt("max", 1);
        if (id.equals("agua")) return String.format(Locale.US, "%.1f L", valor / 1000.0).replace('.', ',');
        if (id.equals("movimento") || id.equals("casa") || id.equals("foco")) return valor + "/" + max + " min";
        if (id.equals("sono")) return valor == 0 ? "—" : (valor / 60) + "h" + String.format(Locale.US, "%02d", valor % 60);
        return valor + "/" + max;
    }

    static RemoteViews montar(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_rotinas);
        v.setOnClickPendingIntent(R.id.titulo, LG.abrirApp(c, "aba:inicio", 9000));
        v.removeAllViews(R.id.linha1);
        v.removeAllViews(R.id.linha2);
        JSONObject s = snapDoDia(c);
        if (s == null) {
            v.setTextViewText(R.id.aviso, "Abra o app uma vez para ligar o widget.");
            return v;
        }
        v.setTextViewText(R.id.aviso, "");
        JSONArray r = LG.arr(s, "rotinas");
        int n = Math.min(8, r.length());
        int porLinha = n > 4 ? (n + 1) / 2 : n;
        for (int i = 0; i < n; i++) {
            JSONObject x = r.optJSONObject(i);
            if (x == null) continue;
            String id = x.optString("id");
            RemoteViews cel = new RemoteViews(c.getPackageName(), R.layout.widget_rotina_cel);
            int valor = x.optInt("valor"), max = Math.max(1, x.optInt("max", 1));
            boolean feito = valor >= max;
            cel.setTextViewText(R.id.cel_icone, x.optString("icone"));
            cel.setTextViewText(R.id.cel_texto, feito ? "✔ " + x.optString("texto") : x.optString("texto"));
            cel.setProgressBar(R.id.cel_barra, max, Math.min(valor, max), false);
            cel.setTextViewText(R.id.cel_botao, botao(id, s));
            cel.setInt(R.id.cel_fundo, "setBackgroundResource", feito ? R.drawable.widget_cel_feita : R.drawable.widget_cel);
            PendingIntent pi;
            if (NATIVAS.contains(id) && temAcaoNativa(id, s)) {
                Intent it = new Intent(c, RotinasWidget.class).setAction(ACAO).putExtra("rotina", id);
                it.setData(Uri.parse("lifegaming://rotina/" + id));
                pi = PendingIntent.getBroadcast(c, 9100 + i, it, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            } else {
                String acao = (id.equals("movimento") || id.equals("casa") || id.equals("foco")) ? "timer:" + id : "rotina:" + id;
                pi = LG.abrirApp(c, acao, 9200 + i);
            }
            cel.setOnClickPendingIntent(R.id.cel_fundo, pi);
            v.addView(i < porLinha ? R.id.linha1 : R.id.linha2, cel);
        }
        return v;
    }

    static boolean temAcaoNativa(String id, JSONObject s) {
        switch (id) {
            case "agua": return true;
            case "remedios": return LG.arr(s, "dosesPend").length() > 0;
            case "refeicao": return LG.arr(s, "refeicoesPend").length() > 0;
            case "higiene": return LG.arr(s, "higienePend").length() > 0;
        }
        return false;
    }

    static String botao(String id, JSONObject s) {
        switch (id) {
            case "agua": return "+" + s.optInt("copo", 250);
            case "remedios": {
                JSONObject d = LG.arr(s, "dosesPend").optJSONObject(0);
                return d != null ? "💊 " + d.optString("horario").substring(0, 5) : "›";
            }
            case "refeicao": return LG.arr(s, "refeicoesPend").length() > 0 ? "+1" : "›";
            case "higiene": return LG.arr(s, "higienePend").length() > 0 ? "+1" : "›";
            case "movimento": case "casa": case "foco": return "▶";
        }
        return "›";
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        if (!ACAO.equals(intent.getAction())) return;
        final String id = intent.getStringExtra("rotina");
        final PendingResult pr = goAsync();
        Executors.newSingleThreadExecutor().execute(() -> {
            String msg;
            try {
                msg = executar(c, id);
            } catch (Exception e) {
                msg = "⚠ " + (e.getMessage() != null ? e.getMessage() : "Falhou. Abra o app.");
            }
            final String m = msg;
            new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(c, m, Toast.LENGTH_SHORT).show());
            LG.atualizarTodos(c);
            pr.finish();
        });
    }

    /** Faz a ação no banco e atualiza o snapshot na hora (sem esperar o app). */
    static String executar(Context c, String id) throws Exception {
        JSONObject s = snapDoDia(c);
        if (s == null) throw new Exception("Abra o app uma vez.");
        String hoje = LG.hoje();
        String msg;
        int soma = 1;
        switch (id) {
            case "agua": {
                int ml = s.optInt("copo", 250);
                LG.rpc(c, "beber_agua", new JSONObject().put("p_ml", ml).put("p_dia", hoje));
                soma = ml;
                msg = "💧 +" + ml + " ml";
                break;
            }
            case "remedios": {
                JSONArray p = LG.arr(s, "dosesPend");
                JSONObject d = p.getJSONObject(0);
                LG.rpc(c, "alternar_dose", new JSONObject().put("p_remedio", d.getString("remedio")).put("p_dia", d.getString("dia"))
                        .put("p_horario", d.getString("horario")).put("p_forcar", true));
                LG.limparNotifDose(c, d.getString("remedio"), d.getString("dia"), d.getString("horario"));
                p.remove(0);
                msg = "💊 " + d.optString("nome") + " tomado!";
                break;
            }
            case "refeicao": case "higiene": {
                JSONArray p = LG.arr(s, id.equals("refeicao") ? "refeicoesPend" : "higienePend");
                String item = p.getString(0);
                LG.rpc(c, "alternar_item", new JSONObject().put("p_tipo", id).put("p_item", item).put("p_dia", hoje));
                p.remove(0);
                msg = id.equals("refeicao") ? "🍽 Refeição registrada! +8 HP" : "🪥 Feito! +4 HP";
                break;
            }
            default:
                return "";
        }
        JSONArray r = LG.arr(s, "rotinas");
        for (int i = 0; i < r.length(); i++) {
            JSONObject x = r.getJSONObject(i);
            if (x.optString("id").equals(id)) {
                int nv = x.optInt("valor") + soma;
                x.put("valor", nv);
                x.put("texto", textoDe(x, nv));
            }
        }
        s.put("sujo", true);
        LG.salvarSnapshot(c, s);
        return msg;
    }

    static void forcar(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        desenharTodos(c, m, m.getAppWidgetIds(new ComponentName(c, RotinasWidget.class)));
    }
}
