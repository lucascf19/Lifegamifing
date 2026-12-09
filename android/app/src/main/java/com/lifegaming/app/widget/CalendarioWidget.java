package com.lifegaming.app.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.widget.RemoteViews;

import com.lifegaming.app.R;

import org.json.JSONObject;

import java.util.Calendar;
import java.util.Locale;

/** Calendário do mês em grade: pontinhos nos dias com compromissos/tarefas. Toque abre o dia no app. */
public class CalendarioWidget extends AppWidgetProvider {
    static final String MUDAR = "com.lifegaming.app.CAL_MUDAR";
    static final String[] MESES = {"Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"};

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        desenharTodos(c, m, ids);
    }

    static void desenharTodos(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, montar(c));
    }

    static int celId(Context c, int i) {
        return c.getResources().getIdentifier("d" + i, "id", c.getPackageName());
    }

    static RemoteViews montar(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_calendario);
        int desloc = LG.prefs(c).getInt("cal_desloc", 0);
        Calendar hoje = Calendar.getInstance();
        Calendar mes = Calendar.getInstance();
        mes.set(Calendar.DAY_OF_MONTH, 1);
        mes.add(Calendar.MONTH, desloc);
        v.setTextViewText(R.id.cal_mes, MESES[mes.get(Calendar.MONTH)] + " " + mes.get(Calendar.YEAR));
        v.setOnClickPendingIntent(R.id.cal_mes, LG.abrirApp(c, "aba:calendario", 9400));
        v.setOnClickPendingIntent(R.id.cal_ant, mudar(c, -1, 9401));
        v.setOnClickPendingIntent(R.id.cal_prox, mudar(c, 1, 9402));
        v.setOnClickPendingIntent(R.id.cal_hoje, mudar(c, 0, 9403));

        JSONObject s = LG.snapshot(c);
        JSONObject dias = s == null ? new JSONObject() : s.optJSONObject("dias");
        if (dias == null) dias = new JSONObject();

        int mesAtual = mes.get(Calendar.MONTH);
        Calendar d = (Calendar) mes.clone();
        int dow = d.get(Calendar.DAY_OF_WEEK) - 1; // 0 = domingo
        d.add(Calendar.DAY_OF_MONTH, -dow);
        for (int i = 0; i < 42; i++) {
            int cid = celId(c, i);
            String iso = String.format(Locale.US, "%04d-%02d-%02d", d.get(Calendar.YEAR), d.get(Calendar.MONTH) + 1, d.get(Calendar.DAY_OF_MONTH));
            boolean doMes = d.get(Calendar.MONTH) == mesAtual;
            boolean ehHoje = d.get(Calendar.YEAR) == hoje.get(Calendar.YEAR) && d.get(Calendar.DAY_OF_YEAR) == hoje.get(Calendar.DAY_OF_YEAR);
            int n = dias.optInt(iso, 0);
            String pontos = n == 0 ? " " : n == 1 ? "•" : n == 2 ? "••" : "•••";
            v.setTextViewText(cid, d.get(Calendar.DAY_OF_MONTH) + "\n" + pontos);
            v.setTextColor(cid, ehHoje ? Color.parseColor("#1A1A1A") : doMes ? Color.WHITE : Color.parseColor("#5A5A5A"));
            v.setInt(cid, "setBackgroundResource", ehHoje ? R.drawable.widget_dia_hoje : n > 0 && doMes ? R.drawable.widget_dia_cheio : R.drawable.widget_dia);
            v.setOnClickPendingIntent(cid, LG.abrirApp(c, "dia:" + iso, 9500 + i));
            // Esconde a 6ª linha se o mês não precisa dela
            d.add(Calendar.DAY_OF_MONTH, 1);
        }
        Calendar fim = (Calendar) mes.clone();
        fim.add(Calendar.DAY_OF_MONTH, -dow + 35);
        v.setViewVisibility(R.id.linha_6, fim.get(Calendar.MONTH) == mesAtual ? android.view.View.VISIBLE : android.view.View.GONE);
        return v;
    }

    static PendingIntent mudar(Context c, int delta, int req) {
        Intent i = new Intent(c, CalendarioWidget.class).setAction(MUDAR).putExtra("delta", delta);
        i.setData(Uri.parse("lifegaming://cal/" + delta));
        return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        if (!MUDAR.equals(intent.getAction())) return;
        int delta = intent.getIntExtra("delta", 0);
        int atual = LG.prefs(c).getInt("cal_desloc", 0);
        LG.prefs(c).edit().putInt("cal_desloc", delta == 0 ? 0 : atual + delta).apply();
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        desenharTodos(c, m, m.getAppWidgetIds(new android.content.ComponentName(c, CalendarioWidget.class)));
    }
}
