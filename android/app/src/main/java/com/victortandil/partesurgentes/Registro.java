package com.victortandil.partesurgentes;

import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.util.Log;
import android.webkit.RenderProcessGoneDetail;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Cierres inesperados y avisos de Android, para el registro de errores de Ajustes. Sin datos de los partes. */
final class Registro {
    private static boolean puesto;
    private Registro() { }
    private static SharedPreferences p(Context c) { return c.getSharedPreferences("registro", Context.MODE_PRIVATE); }

    static synchronized void iniciar(Context x) {
        if (puesto) return;
        puesto = true;
        final Context c = x.getApplicationContext();
        final Thread.UncaughtExceptionHandler antes = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((h, e) -> {
            try {
                Throwable r = e; while (r.getCause() != null && r.getCause() != r) r = r.getCause();
                StringBuilder s = new StringBuilder(); int n = 0;
                for (StackTraceElement t : r.getStackTrace()) if (n < 5 && t.getClassName().startsWith("com.victortandil")) { s.append(n++ > 0 ? " < " : "").append(t.getFileName()).append(':').append(t.getLineNumber()); }
                anotar(c, "cierre", "La app se cerró sola: " + r.getClass().getSimpleName(), s.toString(), 0);
            } catch (Throwable z) { Log.e(MainActivity.TAG, "registro", z); }
            if (antes != null) antes.uncaughtException(h, e);
        });
        if (Build.VERSION.SDK_INT >= 30) try { anteriores(c); } catch (RuntimeException e) { Log.w(MainActivity.TAG, "cierres anteriores: " + e); }
    }

    private static void anteriores(Context c) {
        long visto = p(c).getLong("visto", System.currentTimeMillis()), ult = visto;
        for (ApplicationExitInfo i : c.getSystemService(ActivityManager.class).getHistoricalProcessExitReasons(null, 0, 20)) {
            if (i.getTimestamp() <= visto) continue;
            ult = Math.max(ult, i.getTimestamp());
            int r = i.getReason(); // los de Java ya los anotó el aviso de arriba
            String m = r == ApplicationExitInfo.REASON_CRASH_NATIVE ? "La app se cerró sola por una falla del sistema" : r == ApplicationExitInfo.REASON_ANR ? "La app quedó trabada y Android la cerró"
                : r == ApplicationExitInfo.REASON_LOW_MEMORY ? "Android cerró la app por falta de memoria" : r == ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE ? "Android cerró la app por uso excesivo"
                : r == ApplicationExitInfo.REASON_INITIALIZATION_FAILURE ? "La app no pudo arrancar" : null;
            if (m != null) anotar(c, r == ApplicationExitInfo.REASON_LOW_MEMORY ? "aviso" : "cierre", m, "", i.getTimestamp());
        }
        p(c).edit().putLong("visto", ult).commit();
    }

    static void pantalla(Context c, RenderProcessGoneDetail d) { anotar(c, d.didCrash() ? "cierre" : "aviso", d.didCrash() ? "La pantalla se cayó y se volvió a abrir" : "Android cerró la pantalla para liberar memoria", "", 0); }

    static synchronized void anotar(Context c, String tipo, String m, String x, long t) {
        try {
            JSONArray l = new JSONArray(p(c).getString("l", "[]")); while (l.length() >= 50) l.remove(0);
            l.put(new JSONObject().put("c", tipo).put("m", m).put("x", x).put("t", t > 0 ? t : System.currentTimeMillis()));
            p(c).edit().putString("l", l.toString()).commit();
        } catch (JSONException e) { Log.w(MainActivity.TAG, "registro: " + e); }
    }
    static synchronized String sacar(Context c) { String l = p(c).getString("l", "[]"); p(c).edit().remove("l").commit(); return l; }
}
