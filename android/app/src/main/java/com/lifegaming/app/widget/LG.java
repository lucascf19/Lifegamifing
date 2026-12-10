package com.lifegaming.app.widget;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.app.PendingIntent;

import androidx.core.app.NotificationManagerCompat;

import com.lifegaming.app.MainActivity;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Utilidades compartilhadas pelos widgets: dados salvos pelo app, sessão e chamadas ao Supabase. */
public final class LG {
    private LG() {}

    public static final String PREFS = "lifegaming_widget";
    public static final String K_SNAPSHOT = "snapshot";
    public static final String K_ACAO = "acao_pendente";
    public static final String EXTRA_ACAO = "lg_acao";

    public static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static String hoje() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    public static JSONObject snapshot(Context c) {
        try {
            String s = prefs(c).getString(K_SNAPSHOT, null);
            return s == null ? null : new JSONObject(s);
        } catch (Exception e) {
            return null;
        }
    }

    public static void salvarSnapshot(Context c, JSONObject o) {
        prefs(c).edit().putString(K_SNAPSHOT, o.toString()).apply();
    }

    /** Redesenha todos os widgets. */
    public static void atualizarTodos(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        RotinasWidget.desenharTodos(c, m, m.getAppWidgetIds(new ComponentName(c, RotinasWidget.class)));
        int[] cal = m.getAppWidgetIds(new ComponentName(c, CalendarioWidget.class));
        CalendarioWidget.desenharTodos(c, m, cal);
        if (cal.length > 0) m.notifyAppWidgetViewDataChanged(cal, com.lifegaming.app.R.id.lista_dia);
        CalendarioGradeWidget.desenharTodos(c, m, m.getAppWidgetIds(new ComponentName(c, CalendarioGradeWidget.class)));
        int[] tarefas = m.getAppWidgetIds(new ComponentName(c, TarefasWidget.class));
        TarefasWidget.desenharTodos(c, m, tarefas);
        if (tarefas.length > 0) m.notifyAppWidgetViewDataChanged(tarefas, com.lifegaming.app.R.id.lista_tarefas);
    }

    /** Abre o app já pedindo uma ação (ex.: "dia:2026-12-10", "timer:movimento"). */
    public static PendingIntent abrirApp(Context c, String acao, int req) {
        Intent i = new Intent(c, MainActivity.class);
        i.setAction(Intent.ACTION_VIEW);
        i.setData(Uri.parse("lifegaming://acao/" + Uri.encode(acao == null ? "abrir" : acao)));
        if (acao != null) i.putExtra(EXTRA_ACAO, acao);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Igual a abrirApp, mas mutável: serve de modelo para itens de lista (setPendingIntentTemplate). */
    public static PendingIntent abrirAppMutavel(Context c, String acao, int req) {
        Intent i = new Intent(c, MainActivity.class);
        i.setAction(Intent.ACTION_VIEW);
        i.setData(Uri.parse("lifegaming://acao/" + Uri.encode(acao)));
        i.putExtra(EXTRA_ACAO, acao);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
    }

    // ===== Sessão (a mesma que o app usa; o app guarda aqui via plugin) =====

    static String chaveSessao(JSONObject snap) {
        String url = snap.optString("url", "");
        String ref = url.replace("https://", "").split("\\.")[0];
        return "sb-" + ref + "-auth-token";
    }

    /** Token válido; renova com o refresh_token se estiver vencendo. */
    static synchronized String token(Context c, JSONObject snap) throws Exception {
        String chave = chaveSessao(snap);
        String raw = prefs(c).getString("auth:" + chave, null);
        if (raw == null) throw new Exception("Abra o app e entre na sua conta.");
        JSONObject s = new JSONObject(raw);
        long expira = s.optLong("expires_at", 0);
        long agora = System.currentTimeMillis() / 1000;
        if (expira - agora > 90) return s.getString("access_token");
        // Renova
        JSONObject corpo = new JSONObject().put("refresh_token", s.getString("refresh_token"));
        String resp = http(snap.getString("url") + "/auth/v1/token?grant_type=refresh_token", snap.getString("anon"), null, corpo.toString());
        JSONObject nova = new JSONObject(resp);
        if (!nova.has("expires_at") && nova.has("expires_in")) nova.put("expires_at", agora + nova.getLong("expires_in"));
        prefs(c).edit().putString("auth:" + chave, nova.toString()).apply();
        return nova.getString("access_token");
    }

    /** Chama uma função (RPC) do banco como o usuário logado. */
    public static String rpc(Context c, String fn, JSONObject args) throws Exception {
        JSONObject snap = snapshot(c);
        if (snap == null) throw new Exception("Abra o app uma vez para ligar o widget.");
        String tk = token(c, snap);
        return http(snap.getString("url") + "/rest/v1/rpc/" + fn, snap.getString("anon"), tk, args.toString());
    }

    static String http(String url, String anon, String token, String body) throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        con.setConnectTimeout(10000);
        con.setReadTimeout(15000);
        con.setRequestMethod("POST");
        con.setRequestProperty("apikey", anon);
        con.setRequestProperty("Authorization", "Bearer " + (token != null ? token : anon));
        con.setRequestProperty("Content-Type", "application/json");
        con.setDoOutput(true);
        try (OutputStream os = con.getOutputStream()) {
            os.write(body.getBytes(StandardCharsets.UTF_8));
        }
        int code = con.getResponseCode();
        BufferedReader br = new BufferedReader(new InputStreamReader(code < 400 ? con.getInputStream() : con.getErrorStream(), StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder();
        String l;
        while ((l = br.readLine()) != null) sb.append(l);
        br.close();
        if (code >= 400) throw new Exception("Erro " + code + ": " + sb);
        return sb.toString();
    }

    // ===== Notificação do remédio (mesmo ID que o app usa) =====

    static int idDe(String texto) {
        int h = 0;
        for (int i = 0; i < texto.length(); i++) h = 31 * h + texto.charAt(i);
        return Math.abs(h) % 2_000_000_000;
    }

    static void limparNotifDose(Context c, String remedio, String dia, String horario) {
        String hm = horario.length() >= 5 ? horario.substring(0, 5) : horario;
        NotificationManagerCompat nm = NotificationManagerCompat.from(c);
        nm.cancel(idDe("r" + remedio + dia + hm));
        nm.cancel(idDe("adiado" + remedio + dia + hm));
    }

    static JSONArray arr(JSONObject o, String k) {
        JSONArray a = o.optJSONArray(k);
        return a != null ? a : new JSONArray();
    }
}
