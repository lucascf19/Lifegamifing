package com.lifegaming.app.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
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

import java.util.concurrent.Executors;

/** Widget com a lista de tarefas pendentes (atrasadas e de hoje primeiro). */
public class TarefasWidget extends AppWidgetProvider {
    static final String CONCLUIR = "com.lifegaming.app.CONCLUIR_TAREFA";

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        desenharTodos(c, m, ids);
        m.notifyAppWidgetViewDataChanged(ids, R.id.lista_tarefas);
    }

    static void desenharTodos(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_tarefas);
            Intent svc = new Intent(c, TarefasService.class);
            svc.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
            svc.setData(Uri.parse(svc.toUri(Intent.URI_INTENT_SCHEME)));
            v.setRemoteAdapter(R.id.lista_tarefas, svc);
            v.setEmptyView(R.id.lista_tarefas, R.id.vazio_tarefas);
            JSONObject s = LG.snapshot(c);
            int n = s == null ? 0 : LG.arr(s, "tarefas").length();
            v.setTextViewText(R.id.titulo_tarefas, "📜 Tarefas" + (n > 0 ? " · " + n : ""));
            v.setTextViewText(R.id.vazio_tarefas, s == null ? "Abra o app uma vez para ligar o widget." : "Nada pendente. 🎉");
            v.setOnClickPendingIntent(R.id.titulo_tarefas, LG.abrirApp(c, "aba:tarefas", 9300));
            v.setOnClickPendingIntent(R.id.nova_tarefa, LG.abrirApp(c, "nova_tarefa", 9301));
            Intent t = new Intent(c, TarefasWidget.class).setAction(CONCLUIR);
            PendingIntent tpl = PendingIntent.getBroadcast(c, 9302, t, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
            v.setPendingIntentTemplate(R.id.lista_tarefas, tpl);
            m.updateAppWidget(id, v);
        }
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        if (!CONCLUIR.equals(intent.getAction())) return;
        final String tarefa = intent.getStringExtra("tarefa");
        final String titulo = intent.getStringExtra("titulo");
        if (tarefa == null) return;
        final PendingResult pr = goAsync();
        Executors.newSingleThreadExecutor().execute(() -> {
            String msg;
            try {
                LG.rpc(c, "alternar_tarefa", new JSONObject().put("p_tarefa", tarefa));
                JSONObject s = LG.snapshot(c);
                if (s != null) {
                    JSONArray a = LG.arr(s, "tarefas"), b = new JSONArray();
                    for (int i = 0; i < a.length(); i++) {
                        JSONObject x = a.getJSONObject(i);
                        if (!tarefa.equals(x.optString("id"))) b.put(x);
                    }
                    s.put("tarefas", b);
                    s.put("sujo", true);
                    LG.salvarSnapshot(c, s);
                }
                msg = "✔ " + (titulo != null ? titulo : "Tarefa") + " concluída!";
            } catch (Exception e) {
                msg = "⚠ " + e.getMessage();
            }
            final String m = msg;
            new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(c, m, Toast.LENGTH_SHORT).show());
            LG.atualizarTodos(c);
            pr.finish();
        });
    }
}
