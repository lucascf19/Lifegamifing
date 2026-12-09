package com.lifegaming.app.widget;

import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import com.lifegaming.app.R;

import org.json.JSONArray;
import org.json.JSONObject;

/** Alimenta a lista do widget de tarefas. */
public class TarefasService extends RemoteViewsService {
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
            itens = s == null ? new JSONArray() : LG.arr(s, "tarefas");
        }

        @Override
        public RemoteViews getViewAt(int p) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_tarefa_item);
            JSONObject t = itens.optJSONObject(p);
            if (t == null) return v;
            int prio = t.optInt("prio", 2);
            v.setTextViewText(R.id.item_prio, prio == 1 ? "!!!" : prio == 2 ? "!!" : "!");
            v.setTextColor(R.id.item_prio, prio == 1 ? Color.parseColor("#FF6B6B") : prio == 2 ? Color.parseColor("#FFD400") : Color.parseColor("#9A9A9A"));
            v.setTextViewText(R.id.item_titulo, t.optString("titulo"));
            String sub = t.optString("sub");
            v.setTextViewText(R.id.item_sub, sub);
            v.setTextColor(R.id.item_sub, t.optBoolean("atrasada") ? Color.parseColor("#FF6B6B") : Color.parseColor("#B5B5B5"));
            Intent fill = new Intent();
            fill.putExtra("tarefa", t.optString("id"));
            fill.putExtra("titulo", t.optString("titulo"));
            v.setOnClickFillInIntent(R.id.item_check, fill);
            return v;
        }
    }
}
