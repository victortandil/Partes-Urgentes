package com.victortandil.partesurgentes;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Mantiene la app en memoria y lee la casilla cada cierto tiempo, con su notificación fija.
 * Mientras la pantalla de la app existe, lee esa pantalla. Si la cerraron desde recientes, abre una propia que no se ve.
 */
public class Lectura extends Service {
    static final String LEER = "leer", SALIR = "salir", CANAL = "lectura";
    static final int NOTA = 7;
    static volatile Lectura viva;

    private WebView oculta;
    private boolean paginaLista;
    private PowerManager.WakeLock despierto;
    private String texto = "Iniciando";
    private long proxima;

    // ---------- lo que usa el resto de la app ----------
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("servicio", MODE_PRIVATE); }
    static boolean activa(Context c) { return prefs(c).getBoolean("activa", false); }
    static int minutos(Context c) { return prefs(c).getInt("minutos", 15); }
    static void minutos(Context c, int m) { prefs(c).edit().putInt("minutos", Math.max(BuildConfig.DEBUG ? 1 : 5, Math.min(240, m))).apply(); if (viva != null) { viva.programar(); viva.getSystemService(NotificationManager.class).notify(NOTA, viva.nota()); } }

    /** Se estaba usando al actualizar: después hay que volver a abrirla. */
    static void reabrir(Context c, boolean si) { prefs(c).edit().putBoolean("reabrir", si).commit(); }
    private static void seActualizo(Context c) {
        if (!prefs(c).getBoolean("reabrir", false)) return;
        reabrir(c, false);
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        NotificationManager m = c.getSystemService(NotificationManager.class);
        NotificationChannel k = new NotificationChannel("version", "Actualizaciones", NotificationManager.IMPORTANCE_HIGH);
        m.createNotificationChannel(k);
        m.notify(9, deAlerta(c, c.getString(R.string.app_name) + " se actualizó", "Versión " + BuildConfig.VERSION_NAME + ". Tocar para abrirla", PendingIntent.getActivity(c, 5, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).setChannelId("version").build());
        try { c.startActivity(i); } catch (RuntimeException e) { Log.w(MainActivity.TAG, "Android no dejó reabrir: " + e.getMessage()); } // desde Android 10 suele quedar solo la notificación
    }

    static void iniciar(Context c) {
        prefs(c).edit().putBoolean("activa", true).apply();
        if (viva != null) return;
        try { c.startForegroundService(new Intent(c, Lectura.class)); } catch (RuntimeException e) { Log.w(MainActivity.TAG, "no se pudo iniciar la lectura en segundo plano: " + e.getMessage()); Registro.anotar(c, "aviso", "Android no dejó iniciar la lectura en segundo plano", e.getClass().getSimpleName(), 0); }
    }
    static void terminar(Context c) {
        prefs(c).edit().putBoolean("activa", false).apply();
        alarma(c).cancel(aviso(c, LEER, 1));
        c.stopService(new Intent(c, Lectura.class));
    }
    /** Lo llama la pantalla, la visible o la oculta: tipo leyendo, espera o error. */
    static void estado(Context c, String tipo, String t) {
        Lectura l = viva; if (l == null) return;
        c.getMainExecutor().execute(() -> l.anotar(tipo, t));
    }
    /** Aviso aparte, con sonido, ante una alerta grave. Con el teléfono bloqueado no muestra el detalle. */
    static void alerta(Context c, String titulo, String t) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        NotificationChannel k = new NotificationChannel("alertas", "Alertas de control", NotificationManager.IMPORTANCE_HIGH);
        k.setDescription("Avisa cuando algo informado por un CPR no cierra"); m.createNotificationChannel(k);
        PendingIntent abrir = PendingIntent.getActivity(c, 4, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("ir", "control"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        m.notify(8, deAlerta(c, titulo, t, abrir).setStyle(new Notification.BigTextStyle().bigText(t)).setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(deAlerta(c, titulo, "Desbloquear para ver el detalle", abrir).build()).build());
    }
    static void resumen(Context c, String titulo, String t) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel("resumen", "Resumen de la mañana", NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent abrir = PendingIntent.getActivity(c, 6, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("ir", "resumen"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        m.notify(10, deAlerta(c, titulo, t, abrir).setChannelId("resumen").setStyle(new Notification.BigTextStyle().bigText(t)).setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(deAlerta(c, titulo, "Desbloquear para ver el detalle", abrir).setChannelId("resumen").build()).build());
    }
    private static Notification.Builder deAlerta(Context c, String titulo, String t, PendingIntent abrir) { return new Notification.Builder(c, "alertas").setSmallIcon(R.drawable.ic_estado).setColor(c.getColor(R.color.marca)).setContentTitle(titulo).setContentText(t).setAutoCancel(true).setContentIntent(abrir).setCategory(Notification.CATEGORY_STATUS); }
    /** La app abre su propia pantalla: la oculta se cierra, porque las dos usan los mismos datos. */
    static void soltar() { if (viva != null) viva.cerrarOculta(); }
    static void seCerroLaPantalla(Context c) { if (viva != null && activa(c)) viva.leer(); }

    private static AlarmManager alarma(Context c) { return c.getSystemService(AlarmManager.class); }
    private static PendingIntent aviso(Context c, String accion, int n) { return PendingIntent.getForegroundService(c, n, new Intent(c, Lectura.class).setAction(accion), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE); }

    // ---------- servicio ----------
    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onCreate() {
        super.onCreate(); Registro.iniciar(this);
        viva = this;
        NotificationChannel k = new NotificationChannel(CANAL, "Lectura de la casilla", NotificationManager.IMPORTANCE_LOW);
        k.setDescription("Muestra qué está haciendo la app"); k.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(k);
        despierto = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "partes:lectura");
        despierto.setReferenceCounted(false);
    }

    @Override public int onStartCommand(Intent i, int f, int id) {
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(NOTA, nota(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE); else startForeground(NOTA, nota());
        } catch (RuntimeException e) { Log.w(MainActivity.TAG, "Android no dejó seguir en segundo plano: " + e.getMessage()); Registro.anotar(this, "aviso", "Android no dejó seguir leyendo en segundo plano", e.getClass().getSimpleName(), 0); stopSelf(); return START_NOT_STICKY; }
        String a = i == null ? null : i.getAction();
        if (SALIR.equals(a)) { salir(this); return START_NOT_STICKY; }
        if (!activa(this)) { stopSelf(); return START_NOT_STICKY; }
        programar();
        if (LEER.equals(a) || MainActivity.current == null) leer();
        return START_STICKY;
    }

    @Override public void onDestroy() {
        viva = null; cerrarOculta(); soltarDespierto(); stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }

    /** Salida definitiva: no vuelve a leer hasta que la persona abra la app. */
    static void salir(Context c) {
        MainActivity a = MainActivity.current;
        terminar(c); AvisoPU.todos(c);
        if (a != null) a.finishAndRemoveTask();
    }

    private void programar() {
        long ms = minutos(this) * 60_000L;
        proxima = System.currentTimeMillis() + ms;
        alarma(this).setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + ms, aviso(this, LEER, 1));
    }

    private void leer() {
        despierto.acquire(10 * 60_000L); // se suelta al terminar; el límite es por si algo queda colgado
        MainActivity a = MainActivity.current;
        if (a != null && a.leer()) return;
        if (oculta == null) { abrirOculta(); return; } // al cargar, la página lee sola
        if (paginaLista) oculta.evaluateJavascript("window.__leer&&__leer()", null);
    }

    private void abrirOculta() {
        paginaLista = false;
        oculta = new WebView(getApplicationContext());
        MainActivity.configurar(oculta, getApplicationContext());
        oculta.setWebViewClient(new MainActivity.Paginas(getApplicationContext()) {
            @Override public void onPageFinished(WebView v, String url) { paginaLista = true; }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { Registro.pantalla(getApplicationContext(), d); if (oculta == v) oculta = null; v.destroy(); return true; }
        });
        oculta.layout(0, 0, 400, 800);
        oculta.loadUrl(MainActivity.BASE + "index.html");
    }
    private void cerrarOculta() { if (oculta != null) { WebView v = oculta; oculta = null; v.stopLoading(); v.destroy(); } }
    private void soltarDespierto() { if (despierto.isHeld()) despierto.release(); }

    private void anotar(String tipo, String t) {
        if (viva != this) return;
        texto = t;
        if (!"leyendo".equals(tipo)) soltarDespierto();
        getSystemService(NotificationManager.class).notify(NOTA, nota());
    }

    private Notification nota() {
        PendingIntent abrir = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String sub = proxima > 0 ? "Próxima lectura " + new SimpleDateFormat("HH:mm", Locale.ROOT).format(new Date(proxima)) : null;
        Notification.Builder b = new Notification.Builder(this, CANAL).setSmallIcon(R.drawable.ic_estado).setLargeIcon(BitmapFactory.decodeResource(getResources(), R.drawable.escudo)).setColor(getColor(R.color.marca))
            .setContentTitle(getString(R.string.app_name)).setContentText(texto).setStyle(new Notification.BigTextStyle().bigText(sub == null ? texto : texto + "\n" + sub))
            .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setCategory(Notification.CATEGORY_SERVICE).setVisibility(Notification.VISIBILITY_PUBLIC).setContentIntent(abrir)
            .addAction(new Notification.Action.Builder(null, "Leer ahora", aviso(this, LEER, 2)).build())
            .addAction(new Notification.Action.Builder(null, "Salir", aviso(this, SALIR, 3)).build());
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    /** Después de reiniciar el teléfono o de actualizar la app, sigue si estaba activa. */
    public static class Arranque extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) {
            String a = i.getAction();
            if ((Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) && activa(c)) { iniciar(c); AvisoPU.retomar(c); }
            if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) seActualizo(c);
        }
    }
}
