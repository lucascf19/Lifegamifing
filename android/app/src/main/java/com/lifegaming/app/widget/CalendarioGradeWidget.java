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

/** Mês em grade com barrinhas coloridas (até 3 por dia + "+N"). Tocar num dia abre o app nesse dia, em grade. */
public class CalendarioGradeWidget extends AppWidgetProvider {
    static final String MUDAR = "com.lifegaming.app.GRADE_MUDAR";

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        desenharTodos(c, m, ids);
    }

    static void desenharTodos(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, montar(c));
    }

    static int idDe(Context c, String nome) {
        return c.getResources().getIdentifier(nome, "id", c.getPackageName());
    }

    static RemoteViews montar(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_calendario_grade);
        int desloc = LG.prefs(c).getInt("grade_desloc", 0);
        String hojeIso = LG.hoje();
        Calendar mes = Calendar.getInstance();
        mes.set(Calendar.DAY_OF_MONTH, 1);
        mes.add(Calendar.MONTH, desloc);
        v.setTextViewText(R.id.grade_mes, CalendarioWidget.MESES[mes.get(Calendar.MONTH)] + " " + mes.get(Calendar.YEAR));
        v.setOnClickPendingIntent(R.id.grade_mes, LG.abrirApp(c, "grade:" + hojeIso, 9600));
        v.setOnClickPendingIntent(R.id.grade_ant, mudar(c, -1, 9601));
        v.setOnClickPendingIntent(R.id.grade_prox, mudar(c, 1, 9602));
        v.setOnClickPendingIntent(R.id.grade_hoje, mudar(c, 0, 9603));

        JSONObject s = LG.snapshot(c);
        JSONObject chips = s == null ? null : s.optJSONObject("chips");
        JSONObject nChips = s == null ? null : s.optJSONObject("nChips");
        if (chips == null) chips = new JSONObject();
        if (nChips == null) nChips = new JSONObject();

        int mesAtual = mes.get(Calendar.MONTH);
        Calendar d = (Calendar) mes.clone();
        int dow = d.get(Calendar.DAY_OF_WEEK) - 1;
        d.add(Calendar.DAY_OF_MONTH, -dow);
        for (int i = 0; i < 42; i++) {
            String iso = CalendarioWidget.iso(d);
            boolean doMes = d.get(Calendar.MONTH) == mesAtual;
            boolean ehHoje = iso.equals(hojeIso);
            int col = i % 7;
            int num = idDe(c, "gn" + i);
            v.setTextViewText(num, String.valueOf(d.get(Calendar.DAY_OF_MONTH)));
            int corNum = !doMes ? Color.parseColor("#555555") : col == 0 ? Color.parseColor("#E57373") : col == 6 ? Color.parseColor("#64B5F6") : Color.WHITE;
            v.setTextColor(num, ehHoje ? Color.parseColor("#1A1A1A") : corNum);
            v.setInt(num, "setBackgroundResource", ehHoje ? R.drawable.widget_dia_hoje : 0);

            JSONArray cs = chips.optJSONArray(iso);
            int total = nChips.optInt(iso, cs == null ? 0 : cs.length());
            for (int j = 0; j < 3; j++) {
                int cid = idDe(c, "gx" + i + "_" + j);
                JSONObject ch = cs == null ? null : cs.optJSONObject(j);
                if (ch == null) { v.setViewVisibility(cid, View.GONE); continue; }
                v.setViewVisibility(cid, View.VISIBLE);
                v.setTextViewText(cid, ch.optString("t"));
                int cor;
                try { cor = Color.parseColor(ch.optString("c", "#3B8BD8")); } catch (Exception e) { cor = Color.parseColor("#3B8BD8"); }
                if (!doMes) cor = (cor & 0x00FFFFFF) | 0x66000000; // dias de fora: barrinha apagada
                v.setInt(cid, "setBackgroundColor", cor);
            }
            int mais = idDe(c, "gm" + i);
            if (total > 3) { v.setViewVisibility(mais, View.VISIBLE); v.setTextViewText(mais, "+" + (total - 3)); }
            else v.setViewVisibility(mais, View.GONE);

            v.setOnClickPendingIntent(idDe(c, "gc" + i), LG.abrirApp(c, "grade:" + iso, 9700 + i));
            d.add(Calendar.DAY_OF_MONTH, 1);
        }
        Calendar fim = (Calendar) mes.clone();
        fim.add(Calendar.DAY_OF_MONTH, -dow + 35);
        v.setViewVisibility(R.id.grade_linha_6, fim.get(Calendar.MONTH) == mesAtual ? View.VISIBLE : View.GONE);
        return v;
    }

    static PendingIntent mudar(Context c, int delta, int req) {
        Intent i = new Intent(c, CalendarioGradeWidget.class).setAction(MUDAR).putExtra("delta", delta);
        i.setData(Uri.parse("lifegaming://grade/" + delta));
        return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        if (!MUDAR.equals(intent.getAction())) return;
        int delta = intent.getIntExtra("delta", 0);
        int atual = LG.prefs(c).getInt("grade_desloc", 0);
        LG.prefs(c).edit().putInt("grade_desloc", delta == 0 ? 0 : atual + delta).apply();
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        desenharTodos(c, m, m.getAppWidgetIds(new ComponentName(c, CalendarioGradeWidget.class)));
    }
}
