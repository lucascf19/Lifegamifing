package com.lifegaming.app.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;

import com.lifegaming.app.R;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.Locale;

/**
 * Calendário resumido: pontinhos nos dias com coisas. Tocar num dia seleciona o dia e mostra
 * tudo dele numa lista embaixo da grade (aumente o widget para ver mais). Tocar na lista abre o app no dia.
 */
public class CalendarioWidget extends AppWidgetProvider {
    static final String MUDAR = "com.lifegaming.app.CAL_MUDAR";
    static final String SELECIONAR = "com.lifegaming.app.CAL_SELECIONAR";
    static final String K_SEL = "cal_sel";
    static final String[] MESES = {"Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"};
    static final String[] SEMANA = {"Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"};

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        desenharTodos(c, m, ids);
        m.notifyAppWidgetViewDataChanged(ids, R.id.lista_dia);
    }

    static void desenharTodos(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, montar(c, id));
    }

    static int celId(Context c, int i) {
        return c.getResources().getIdentifier("d" + i, "id", c.getPackageName());
    }

    static String iso(Calendar d) {
        return String.format(Locale.US, "%04d-%02d-%02d", d.get(Calendar.YEAR), d.get(Calendar.MONTH) + 1, d.get(Calendar.DAY_OF_MONTH));
    }

    /** Dia selecionado (hoje, se nada foi tocado ou se a seleção ficou no passado de outro dia). */
    static String selecionado(Context c) {
        String s = LG.prefs(c).getString(K_SEL, null);
        return s == null ? LG.hoje() : s;
    }

    static RemoteViews montar(Context c, int widgetId) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_calendario);
        int desloc = LG.prefs(c).getInt("cal_desloc", 0);
        String sel = selecionado(c);
        String hojeIso = LG.hoje();
        Calendar mes = Calendar.getInstance();
        mes.set(Calendar.DAY_OF_MONTH, 1);
        mes.add(Calendar.MONTH, desloc);
        v.setTextViewText(R.id.cal_mes, MESES[mes.get(Calendar.MONTH)] + " " + mes.get(Calendar.YEAR));
        v.setOnClickPendingIntent(R.id.cal_mes, LG.abrirApp(c, "aba:calendario", 9400));
        v.setOnClickPendingIntent(R.id.cal_ant, mudar(c, -1, 9401));
        v.setOnClickPendingIntent(R.id.cal_prox, mudar(c, 1, 9402));
        v.setOnClickPendingIntent(R.id.cal_hoje, mudar(c, 0, 9403));

        JSONObject s = LG.snapshot(c);
        JSONObject dias = s == null ? null : s.optJSONObject("dias");
        if (dias == null) dias = new JSONObject();

        int mesAtual = mes.get(Calendar.MONTH);
        Calendar d = (Calendar) mes.clone();
        int dow = d.get(Calendar.DAY_OF_WEEK) - 1; // 0 = domingo
        d.add(Calendar.DAY_OF_MONTH, -dow);
        for (int i = 0; i < 42; i++) {
            int cid = celId(c, i);
            String iso = iso(d);
            boolean doMes = d.get(Calendar.MONTH) == mesAtual;
            boolean ehHoje = iso.equals(hojeIso);
            boolean ehSel = iso.equals(sel);
            int n = dias.optInt(iso, 0);
            String pontos = n == 0 ? " " : n == 1 ? "•" : n == 2 ? "••" : "•••";
            v.setTextViewText(cid, d.get(Calendar.DAY_OF_MONTH) + "\n" + pontos);
            v.setTextColor(cid, ehHoje ? Color.parseColor("#1A1A1A") : doMes ? Color.WHITE : Color.parseColor("#5A5A5A"));
            v.setInt(cid, "setBackgroundResource", ehHoje ? R.drawable.widget_dia_hoje : ehSel ? R.drawable.widget_dia_sel
                : n > 0 && doMes ? R.drawable.widget_dia_cheio : R.drawable.widget_dia);
            v.setOnClickPendingIntent(cid, selecionar(c, iso, 9500 + i));
            d.add(Calendar.DAY_OF_MONTH, 1);
        }
        Calendar fim = (Calendar) mes.clone();
        fim.add(Calendar.DAY_OF_MONTH, -dow + 35);
        v.setViewVisibility(R.id.linha_6, fim.get(Calendar.MONTH) == mesAtual ? View.VISIBLE : View.GONE);

        // Lista do dia selecionado
        JSONObject agenda = s == null ? null : s.optJSONObject("agenda");
        JSONArray itens = agenda == null ? null : agenda.optJSONArray(sel);
        int n = itens == null ? 0 : itens.length();
        v.setTextViewText(R.id.dia_titulo, tituloDia(sel, hojeIso) + (n > 0 ? " · " + n + (n == 1 ? " item" : " itens") : "") + "  ›");
        v.setOnClickPendingIntent(R.id.dia_titulo, LG.abrirApp(c, "dia:" + sel, 9450));
        Intent svc = new Intent(c, DiaService.class);
        svc.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
        svc.setData(Uri.parse(svc.toUri(Intent.URI_INTENT_SCHEME)));
        v.setRemoteAdapter(R.id.lista_dia, svc);
        v.setEmptyView(R.id.lista_dia, R.id.vazio_dia);
        v.setTextViewText(R.id.vazio_dia, s == null ? "Abra o app uma vez para ligar o widget." : "Nada neste dia.");
        v.setPendingIntentTemplate(R.id.lista_dia, LG.abrirAppMutavel(c, "dia:" + sel, 9451));
        return v;
    }

    static String tituloDia(String iso, String hojeIso) {
        try {
            String[] p = iso.split("-");
            Calendar d = Calendar.getInstance();
            d.set(Integer.parseInt(p[0]), Integer.parseInt(p[1]) - 1, Integer.parseInt(p[2]));
            String base = SEMANA[d.get(Calendar.DAY_OF_WEEK) - 1] + ", " + d.get(Calendar.DAY_OF_MONTH) + "/" + (d.get(Calendar.MONTH) + 1);
            return iso.equals(hojeIso) ? "Hoje · " + base : base;
        } catch (Exception e) {
            return iso;
        }
    }

    static PendingIntent mudar(Context c, int delta, int req) {
        Intent i = new Intent(c, CalendarioWidget.class).setAction(MUDAR).putExtra("delta", delta);
        i.setData(Uri.parse("lifegaming://cal/" + delta));
        return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static PendingIntent selecionar(Context c, String iso, int req) {
        Intent i = new Intent(c, CalendarioWidget.class).setAction(SELECIONAR).putExtra("dia", iso);
        i.setData(Uri.parse("lifegaming://cal/sel/" + iso));
        return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        String a = intent.getAction();
        if (MUDAR.equals(a)) {
            int delta = intent.getIntExtra("delta", 0);
            int atual = LG.prefs(c).getInt("cal_desloc", 0);
            LG.prefs(c).edit().putInt("cal_desloc", delta == 0 ? 0 : atual + delta).apply();
            if (delta == 0) LG.prefs(c).edit().remove(K_SEL).apply();
        } else if (SELECIONAR.equals(a)) {
            String dia = intent.getStringExtra("dia");
            if (dia != null) LG.prefs(c).edit().putString(K_SEL, dia).apply();
        } else {
            return;
        }
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, CalendarioWidget.class));
        desenharTodos(c, m, ids);
        m.notifyAppWidgetViewDataChanged(ids, R.id.lista_dia);
    }
}
