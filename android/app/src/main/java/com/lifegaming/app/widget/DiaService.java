package com.lifegaming.app.widget;

import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import com.lifegaming.app.R;

import org.json.JSONArray;
import org.json.JSONObject;

/** Alimenta a lista "o que vai rolar no dia" do widget Calendário + dia. */
public class DiaService extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Fabrica(getApplicationContext());
    }

    static class Fabrica implements RemoteViewsFactory {
        final Context c;
        JSONArray itens = new JSONArray();

        Fabrica(Context c) { this.c = c; }

        @Override public void onCreate() {}
        @Override public void onDestroy() {}
        @Override public int getCount() { return itens.length(); }
        @Override public RemoteViews getLoadingView() { return null; }
        @Override public int getViewTypeCount() { return 1; }
        @Override public long getItemId(int p) { return p; }
        @Override public boolean hasStableIds() { return false; }

        @Override
        public void onDataSetChanged() {
            JSONObject s = LG.snapshot(c);
            JSONObject agenda = s == null ? null : s.optJSONObject("agenda");
            JSONArray a = agenda == null ? null : agenda.optJSONArray(CalendarioWidget.selecionado(c));
            itens = a == null ? new JSONArray() : a;
        }

        @Override
        public RemoteViews getViewAt(int p) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_dia_item);
            JSONObject t = itens.optJSONObject(p);
            if (t == null) return v;
            boolean feito = t.optBoolean("f");
            String k = t.optString("k");
            String icone = "evento".equals(k) ? "📅 " : "parceiro".equals(k) ? "👤 " : "tarefa".equals(k) ? "📜 "
                : "habito".equals(k) ? "⚔ " : "remedio".equals(k) ? "💊 " : "lembrete".equals(k) ? "🔔 " : "";
            String h = t.optString("h");
            v.setTextViewText(R.id.item_hora, h.isEmpty() ? "—" : h);
            v.setTextViewText(R.id.item_texto, (feito ? "✓ " : "") + icone + t.optString("t"));
            v.setTextColor(R.id.item_texto, feito ? Color.parseColor("#7A7A7A") : Color.WHITE);
            int cor;
            try { cor = Color.parseColor(t.optString("c", "#9A9A9A")); } catch (Exception e) { cor = Color.GRAY; }
            v.setInt(R.id.item_cor, "setBackgroundColor", cor);
            v.setOnClickFillInIntent(R.id.item_dia, new Intent());
            return v;
        }
    }
}
