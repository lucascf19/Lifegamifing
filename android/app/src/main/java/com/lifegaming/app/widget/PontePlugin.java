package com.lifegaming.app.widget;

import android.content.Intent;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

/** Ponte app ↔ widgets: guarda a sessão e os dados do dia, e entrega ações tocadas nos widgets. */
@CapacitorPlugin(name = "LifeWidget")
public class PontePlugin extends Plugin {

    @Override
    public void load() {
        guardarAcao(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (guardarAcao(intent)) notifyListeners("acao", new JSObject(), true);
    }

    private boolean guardarAcao(Intent intent) {
        if (intent == null) return false;
        String a = intent.getStringExtra(LG.EXTRA_ACAO);
        if (a == null) return false;
        intent.removeExtra(LG.EXTRA_ACAO);
        LG.prefs(getContext()).edit().putString(LG.K_ACAO, a).apply();
        return true;
    }

    @PluginMethod
    public void pegarAcao(PluginCall call) {
        String a = LG.prefs(getContext()).getString(LG.K_ACAO, null);
        LG.prefs(getContext()).edit().remove(LG.K_ACAO).apply();
        JSObject r = new JSObject();
        r.put("acao", a);
        call.resolve(r);
    }

    // Armazenamento da sessão do Supabase (o widget usa a mesma)
    @PluginMethod
    public void getItem(PluginCall call) {
        JSObject r = new JSObject();
        r.put("value", LG.prefs(getContext()).getString("auth:" + call.getString("key"), null));
        call.resolve(r);
    }

    @PluginMethod
    public void setItem(PluginCall call) {
        LG.prefs(getContext()).edit().putString("auth:" + call.getString("key"), call.getString("value")).apply();
        call.resolve();
    }

    @PluginMethod
    public void removeItem(PluginCall call) {
        LG.prefs(getContext()).edit().remove("auth:" + call.getString("key")).apply();
        call.resolve();
    }

    @PluginMethod
    public void salvar(PluginCall call) {
        try {
            JSONObject o = new JSONObject(call.getString("json"));
            LG.salvarSnapshot(getContext(), o);
            LG.atualizarTodos(getContext());
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }
}
