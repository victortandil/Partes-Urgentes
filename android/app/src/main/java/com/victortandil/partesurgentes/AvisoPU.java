package com.victortandil.partesurgentes;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Map;

/**
 * Avisos de partes urgentes. Uno común por cada delito, que se va al tocarlo.
 * Los graves suenan como una alarma y se repiten cada cinco minutos hasta que alguien los ve o los cancela, aunque se reinicie el teléfono.
 */
public class AvisoPU extends BroadcastReceiver {
    static final long CADA = BuildConfig.DEBUG ? 20_000L : 5 * 60_000L;
    private static final String VISTO = "visto", REPETIR = "repetir";
    private static final long[] VIBRA = { 0, 700, 250, 700, 250, 700, 250, 1200 };

    /** Solo quedan guardados los graves que nadie vio. No llevan nombres de personas: tipo, CPR, número y lugar. */
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("avisospu", Context.MODE_PRIVATE); }
    static boolean valido(String id) { return id != null && id.matches("[0-9]{1,18}"); }

    static synchronized void poner(Context c, String id, String titulo, String texto, boolean grave) {
        if (!valido(id)) return;
        if (grave) try { prefs(c).edit().putString(id, new JSONObject().put("t", titulo).put("x", texto).put("n", 1).toString()).commit(); } catch (JSONException e) { Log.w(MainActivity.TAG, "aviso: " + e.getMessage()); }
        mostrar(c, id, titulo, texto, grave);
        if (grave) programar(c);
    }
    /** Lo vieron o lo cancelaron. */
    static synchronized void visto(Context c, String id) {
        if (!valido(id)) return;
        c.getSystemService(NotificationManager.class).cancel("pu" + id, 20);
        prefs(c).edit().remove(id).commit();
        if (prefs(c).getAll().isEmpty()) c.getSystemService(AlarmManager.class).cancel(repetir(c));
    }
    static void todos(Context c) { for (String id : prefs(c).getAll().keySet().toArray(new String[0])) visto(c, id); }
    static String pendientes(Context c) {
        JSONArray l = new JSONArray();
        for (Map.Entry<String, ?> e : prefs(c).getAll().entrySet()) try { l.put(new JSONObject(String.valueOf(e.getValue())).put("id", e.getKey())); } catch (JSONException x) { prefs(c).edit().remove(e.getKey()).apply(); }
        return l.toString();
    }
    /** Al reiniciar el teléfono las alarmas se pierden: si quedaba alguno, vuelve a sonar. */
    static void retomar(Context c) { if (!prefs(c).getAll().isEmpty()) sonarOtraVez(c); }

    private static synchronized void sonarOtraVez(Context c) {
        SharedPreferences p = prefs(c); boolean hay = false;
        for (Map.Entry<String, ?> e : p.getAll().entrySet()) try {
            JSONObject o = new JSONObject(String.valueOf(e.getValue())); o.put("n", o.optInt("n", 1) + 1); p.edit().putString(e.getKey(), o.toString()).commit();
            c.getSystemService(NotificationManager.class).cancel("pu" + e.getKey(), 20); mostrar(c, e.getKey(), o.getString("t"), o.getString("x"), true); hay = true;
        } catch (JSONException x) { p.edit().remove(e.getKey()).commit(); }
        if (hay) programar(c);
    }

    private static PendingIntent repetir(Context c) { return PendingIntent.getBroadcast(c, 30, new Intent(c, AvisoPU.class).setAction(REPETIR), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE); }
    /** Como la alarma del reloj: con el teléfono en reposo las demás se atrasan más de cinco minutos. */
    private static void programar(Context c) {
        AlarmManager a = c.getSystemService(AlarmManager.class); long t = System.currentTimeMillis() + CADA;
        try { a.setAlarmClock(new AlarmManager.AlarmClockInfo(t, PendingIntent.getActivity(c, 31, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)), repetir(c)); }
        catch (SecurityException e) { a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, repetir(c)); }
    }

    private static void canales(NotificationManager m) {
        NotificationChannel d = new NotificationChannel("delitos", "Partes urgentes de delitos", NotificationManager.IMPORTANCE_HIGH); d.setDescription("Un aviso por cada delito que llega"); m.createNotificationChannel(d);
        NotificationChannel g = new NotificationChannel("graves", "Partes urgentes graves", NotificationManager.IMPORTANCE_HIGH); g.setDescription("Suena como una alarma y se repite cada cinco minutos hasta que se vea o se cancele");
        Uri s = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM); if (s == null) s = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        g.setSound(s, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        g.enableVibration(true); g.setVibrationPattern(VIBRA); g.enableLights(true); g.setLightColor(0xFFFF0000); g.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE); m.createNotificationChannel(g);
    }
    private static Notification.Builder base(Context c, String id, String titulo, String texto, boolean grave) {
        int n = id.hashCode();
        PendingIntent abrir = PendingIntent.getActivity(c, n, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).setData(Uri.parse("aviso:" + id)).putExtra("ir", "pu:" + id), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent listo = PendingIntent.getBroadcast(c, n, new Intent(c, AvisoPU.class).setAction(VISTO).setData(Uri.parse("aviso:" + id)).putExtra("id", id), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = new Notification.Builder(c, grave ? "graves" : "delitos").setSmallIcon(R.drawable.ic_estado).setColor(grave ? 0xFFB3261E : c.getColor(R.color.marca)).setContentTitle(titulo).setContentText(texto).setAutoCancel(true).setContentIntent(abrir).setDeleteIntent(listo).setCategory(grave ? Notification.CATEGORY_ALARM : Notification.CATEGORY_EVENT);
        if (grave) b.setColorized(true).addAction(new Notification.Action.Builder(null, "Ver el parte", abrir).build()).addAction(new Notification.Action.Builder(null, "Cancelar aviso", listo).build());
        return b;
    }
    private static void mostrar(Context c, String id, String titulo, String texto, boolean grave) {
        NotificationManager m = c.getSystemService(NotificationManager.class); canales(m);
        String t = grave ? texto + "\nSe repite cada 5 minutos hasta que se vea o se cancele." : texto;
        m.notify("pu" + id, 20, base(c, id, titulo, texto, grave).setStyle(new Notification.BigTextStyle().bigText(t)).setVisibility(Notification.VISIBILITY_PRIVATE)
            .setPublicVersion(base(c, id, grave ? "Parte urgente grave" : "Parte urgente nuevo", "Desbloquear para ver el detalle", grave).build()).build());
    }

    @Override public void onReceive(Context c, Intent i) {
        if (VISTO.equals(i.getAction())) visto(c, i.getStringExtra("id"));
        else if (REPETIR.equals(i.getAction())) sonarOtraVez(c);
    }
}
