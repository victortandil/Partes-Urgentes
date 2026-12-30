package com.victortandil.partesurgentes;

import android.Manifest;
import android.app.Activity;
import android.app.KeyguardManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.core.content.FileProvider;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Contenedor de la app: bloqueo con PIN o huella, clave guardada en el almacén seguro de Android y actualización. */
public class MainActivity extends Activity {
    static final String TAG = "Partes", HOST = "appassets.androidplatform.net", BASE = "https://" + HOST + "/";
    static final String VERSIONES = "https://github.com/victortandil/partes-urgentes/releases/download/";
    static final int CAMARA = 1, ORIGENES = 2, COPIA = 77, ARCHIVO = 3, NOTIFICACIONES = 4;
    static final long GRACIA = 120_000; // al volver después de dos minutos pide el PIN o la huella otra vez
    static volatile MainActivity current;

    private WebView web;
    private FrameLayout root;
    private View candado;
    private TextView aviso;
    private boolean lista, preguntando, abierta;
    private long salio;
    private String porInstalar;
    private ValueCallback<Uri[]> elegir;
    private static final java.util.Set<String> SITIOS = new java.util.HashSet<>(java.util.Arrays.asList("www.bing.com", "news.google.com", "normas.gba.gob.ar", "servicios.infoleg.gob.ar", "www.argentina.gob.ar", "www.boletinoficial.gob.ar"));
    /** Medios de los once partidos: se lee su canal de noticias. */
    private static final java.util.Set<String> MEDIOS = new java.util.HashSet<>(java.util.Arrays.asList("abchoy.com.ar", "ahoralm.com.ar", "alvearya.com.ar", "cdnoticias.com", "diarioeltiempo.com.ar", "diariolamanana.com.ar", "eldiarioderauch.com.ar", "eldiariodetandil.com", "eleco.com.ar", "elfenixdigital.com", "enlineanoticias.com.ar", "fm10bolivar.com.ar", "infoeme.com", "lanuevaverdadderauch.ar", "lu22.com.ar", "noticiaslasflores.com.ar", "ohlaprida.com.ar", "olavarriahoy.com.ar", "verte.tv"));
    private static final java.util.regex.Pattern META_FOTO = java.util.regex.Pattern.compile("<meta\\b[^>]*(?:property|name)=[\"']?(?:og:image(?::secure_url|:url)?|twitter:image(?::src)?)[\"'\\s][^>]*>", java.util.regex.Pattern.CASE_INSENSITIVE), META_CONT = java.util.regex.Pattern.compile("content=([\"'])(.*?)\\1", java.util.regex.Pattern.CASE_INSENSITIVE | java.util.regex.Pattern.DOTALL);
    private static class Bajada { byte[] b; String tipo; URL u; }
    /** Con libre, cualquier página pública de internet y solo para fotos; nunca un equipo de la red propia. */
    private static Bajada bajar(URL u, boolean libre, int max) throws IOException {
        for (int i = 0; i < 5; i++) {
            String h = u.getHost(); boolean si = "https".equals(u.getProtocol()) && u.getPort() == -1 && u.getUserInfo() == null;
            if (libre) for (java.net.InetAddress a : java.net.InetAddress.getAllByName(h)) si &= !a.isSiteLocalAddress() && !a.isLoopbackAddress() && !a.isLinkLocalAddress() && !a.isAnyLocalAddress() && !a.isMulticastAddress() && (a.getAddress()[0] & 0xfe) != 0xfc;
            else si &= SITIOS.contains(h) || MEDIOS.contains(h.replaceFirst("^www\\.", ""));
            if (!si) throw new IOException("dirección no permitida");
            HttpURLConnection c = (HttpURLConnection) u.openConnection(); c.setConnectTimeout(15000); c.setReadTimeout(25000); c.setInstanceFollowRedirects(false);
            c.setRequestProperty("User-Agent", "Mozilla/5.0 SIPRE-Gestion"); c.setRequestProperty("Accept-Language", "es-AR,es"); int q = c.getResponseCode();
            if (q >= 300 && q < 400) { u = new URL(u, c.getHeaderField("Location")); c.disconnect(); continue; }
            if (q != 200) throw new IOException("respuesta " + q);
            java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream(); byte[] z = new byte[16384]; int k;
            try (InputStream in = c.getInputStream()) { while ((k = in.read(z)) > 0 && o.size() < max) o.write(z, 0, k); }
            Bajada r = new Bajada(); r.b = o.toByteArray(); r.tipo = c.getContentType() == null ? "" : c.getContentType(); r.u = u; return r;
        }
        throw new IOException("demasiados desvíos");
    }
    private final ExecutorService io = Executors.newSingleThreadExecutor();

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); Registro.iniciar(this);
        current = this;
        getSystemService(android.app.NotificationManager.class).cancel(9);
        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.marca));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        else root.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        if (Build.VERSION.SDK_INT >= 33) { setRecentsScreenshotEnabled(false); getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::volver); }
        root.setOnApplyWindowInsetsListener((v, in) -> { margenes(in); return in; });
        borrar(new File(getCacheDir(), "salida"));
        candado = armarCandado();
        root.addView(candado, new FrameLayout.LayoutParams(-1, -1));
        if (b == null) recibir(getIntent());
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); recibir(i); }

    // ---------- copia de los datos que mandaron desde otro celular ----------
    private volatile String destino;
    private File entrada() { return new File(getCacheDir(), "entrada.sipre"); }
    @SuppressWarnings("deprecation") private void recibir(Intent i) {
        if (i == null) return;
        String d = i.getStringExtra("ir"); boolean pu = d != null && d.startsWith("pu:") && AvisoPU.valido(d.substring(3)); if (pu) AvisoPU.visto(this, d.substring(3));
        if (pu || "control".equals(d) || "resumen".equals(d)) { destino = d; if (lista) js("ir", d); }
        Uri u = Intent.ACTION_VIEW.equals(i.getAction()) ? i.getData() : Intent.ACTION_SEND.equals(i.getAction()) ? (Uri) i.getParcelableExtra(Intent.EXTRA_STREAM) : null;
        if (u == null || !"content".equals(u.getScheme()) || (getPackageName() + ".archivos").equals(u.getAuthority())) return;
        io.execute(() -> {
            File f = new File(getCacheDir(), "entrada.tmp"); boolean bien = false;
            try (InputStream in = getContentResolver().openInputStream(u); OutputStream o = new FileOutputStream(f)) {
                byte[] b = new byte[1 << 16]; int k, n = 0;
                while ((k = in.read(b)) > 0) { if (n == 0 && !new String(b, 0, Math.min(k, 6), StandardCharsets.US_ASCII).equals("SIPRE1")) throw new IOException("no es una copia"); n += k; if (n > 150_000_000) throw new IOException("muy grande"); o.write(b, 0, k); }
                bien = n > 0;
            } catch (Exception e) { Log.w(TAG, "copia: " + e.getMessage()); }
            if (bien && f.renameTo(entrada())) js("copia", "");
            else { f.delete(); runOnUiThread(() -> android.widget.Toast.makeText(this, "Ese archivo no es una copia de " + getString(R.string.app_name), android.widget.Toast.LENGTH_LONG).show()); }
        });
    }

    private static void borrar(File d) { File[] l = d.listFiles(); if (l != null) for (File f : l) f.delete(); }

    // ---------- bloqueo ----------
    private View armarCandado() {
        float d = getResources().getDisplayMetrics().density;
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL); c.setGravity(Gravity.CENTER); c.setBackgroundColor(getColor(R.color.marca)); c.setPadding((int) (32 * d), 0, (int) (32 * d), 0); c.setClickable(true);
        ImageView i = new ImageView(this); i.setImageResource(R.mipmap.ic_fg); c.addView(i, new LinearLayout.LayoutParams((int) (260 * d), (int) (260 * d)));
        TextView t = new TextView(this); t.setText(R.string.app_name); t.setTextColor(Color.WHITE); t.setTextSize(24); t.setGravity(Gravity.CENTER); c.addView(t);
        aviso = new TextView(this); aviso.setTextColor(0xCCFFFFFF); aviso.setTextSize(16); aviso.setGravity(Gravity.CENTER); aviso.setPadding(0, (int) (12 * d), 0, (int) (20 * d)); aviso.setText("Desbloquear para ver los partes"); c.addView(aviso);
        Button b = new Button(this); b.setText("Desbloquear"); b.setAllCaps(false); b.setTextSize(16); b.setOnClickListener(v -> desbloquear()); c.addView(b);
        return c;
    }

    private void bloquear() { abierta = false; candado.setVisibility(View.VISIBLE); candado.bringToFront(); if (web != null) web.setVisibility(View.INVISIBLE); barras(true); }

    private void abrir() {
        abierta = true;
        if (web == null) { Lectura.soltar(); crearWeb(); }
        web.setVisibility(View.VISIBLE); candado.setVisibility(View.GONE); barras(oscuro);
    }

    private void desbloquear() {
        if (preguntando || abierta) return;
        if (!getSystemService(KeyguardManager.class).isDeviceSecure()) {
            aviso.setText("Este celular no tiene PIN, patrón ni huella. Para cuidar los datos de los partes hay que ponerle un bloqueo de pantalla.");
            startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS));
            return;
        }
        BiometricPrompt.Builder p = new BiometricPrompt.Builder(this).setTitle(getString(R.string.app_name)).setSubtitle("Confirmar que es usted");
        if (Build.VERSION.SDK_INT >= 30) p.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
        else p.setDeviceCredentialAllowed(true);
        preguntando = true;
        p.build().authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { preguntando = false; abrir(); }
            @Override public void onAuthenticationError(int c, CharSequence s) { preguntando = false; }
        });
    }

    @Override protected void onStart() { super.onStart(); if (abierta && salio > 0 && SystemClock.elapsedRealtime() - salio > GRACIA) bloquear(); salio = 0; }
    @Override protected void onStop() { super.onStop(); salio = SystemClock.elapsedRealtime(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); if (!abierta && getSystemService(KeyguardManager.class).isDeviceSecure()) root.post(this::desbloquear); }
    @Override protected void onPause() { super.onPause(); if (web != null && Lectura.viva == null) web.onPause(); }
    @Override protected void onDestroy() { if (current == this) current = null; if (web != null) { root.removeAllViews(); web.destroy(); web = null; } io.shutdown(); super.onDestroy(); if (current == null) Lectura.seCerroLaPantalla(getApplicationContext()); }

    /** La pide el servicio de lectura. Falso si la pantalla todavía no está cargada. */
    boolean leer() { if (web == null) return false; if (lista) web.evaluateJavascript("window.__leer&&__leer()", null); return true; }

    /** Lo común a la pantalla visible y a la oculta. */
    static void configurar(WebView w, Context app) {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        w.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false); // sigue leyendo aunque no se vea
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100); s.setSupportZoom(false); s.setMediaPlaybackRequiresUserGesture(false); s.setGeolocationEnabled(false);
        if (BuildConfig.DEBUG) s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW); // solo la prueba automática, contra un lector simulado
        w.addJavascriptInterface(new Puente(app), "Nativo");
    }

    // ---------- pantalla ----------
    private void crearWeb() {
        lista = false;
        web = new WebView(this);
        configurar(web, getApplicationContext());
        web.setBackgroundColor(getColor(R.color.marca));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Pantalla(), "NativoPantalla");
        web.setWebViewClient(new Cliente());
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage m) { Log.i(TAG, m.messageLevel() + " " + m.message() + " @" + m.sourceId() + ":" + m.lineNumber()); return true; }
            @Override public void onPermissionRequest(PermissionRequest r) { boolean si = HOST.equals(r.getOrigin().getHost()) && checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED; for (String x : r.getResources()) si &= x.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE); if (si) r.grant(r.getResources()); else r.deny(); }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (elegir != null) elegir.onReceiveValue(null);
                elegir = cb;
                boolean imagen = p.getAcceptTypes().length > 0 && p.getAcceptTypes()[0].startsWith("image/");
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(imagen ? "image/*" : "*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { startActivityForResult(i, ARCHIVO); return true; } catch (ActivityNotFoundException e) { elegir = null; return false; }
            }
        });
        root.addView(web, 0, new FrameLayout.LayoutParams(-1, -1));
        web.loadUrl(BASE + "index.html");
    }

    private void margenes(WindowInsets in) {
        int arriba, abajo, teclado = 0, izq, der;
        if (Build.VERSION.SDK_INT >= 30) {
            android.graphics.Insets a = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            arriba = a.top; abajo = a.bottom; izq = a.left; der = a.right; teclado = in.getInsets(WindowInsets.Type.ime()).bottom;
        } else {
            arriba = in.getSystemWindowInsetTop(); abajo = in.getSystemWindowInsetBottom(); izq = in.getSystemWindowInsetLeft(); der = in.getSystemWindowInsetRight();
            if (abajo > 200 * getResources().getDisplayMetrics().density) { teclado = abajo; abajo = 0; }
        }
        root.setPadding(izq, 0, der, teclado);
        if (!lista || web == null) return;
        float d = getResources().getDisplayMetrics().density;
        web.evaluateJavascript("document.documentElement.style.setProperty('--st','" + arriba / d + "px');document.documentElement.style.setProperty('--sb','" + (teclado > 0 ? 0 : abajo / d) + "px')", null);
    }

    private boolean oscuro;
    private void barras(boolean abajoOscuro) { // arriba la cabecera siempre es oscura
        if (Build.VERSION.SDK_INT < 30) return;
        WindowInsetsController c = getWindow().getInsetsController(); int n = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        if (c != null) c.setSystemBarsAppearance(abajoOscuro ? 0 : n, n | WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS);
    }

    void js(String tipo, String dato) { String c = "window.__aviso&&__aviso(" + JSONObject.quote(tipo) + "," + JSONObject.quote(dato) + ")"; runOnUiThread(() -> { if (web != null) web.evaluateJavascript(c, null); }); }

    private void volver() { if (!abierta || web == null || !lista) { moveTaskToBack(true); return; } web.evaluateJavascript("window.__volver?__volver():false", r -> { if (!"true".equals(r)) moveTaskToBack(true); }); }
    @Override public void onBackPressed() { volver(); }

    private class Cliente extends Paginas {
        Cliente() { super(MainActivity.this); }
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost())) return !"/index.html".equals(u.getPath()); // la app es una sola página: nunca se va a otra
            String s = u.getScheme();
            if (r.isForMainFrame() && "smsto".equals(s)) { // abre la app de mensajes con el texto escrito; enviarlo lo decide la persona
                String p = u.getSchemeSpecificPart(), e = u.getEncodedSchemeSpecificPart(); int i = e.indexOf("?body="); String n = i < 0 ? p : Uri.decode(e.substring(0, i));
                try { startActivity(new Intent(Intent.ACTION_SENDTO, Uri.fromParts("smsto", n, null)).putExtra("sms_body", i < 0 ? "" : Uri.decode(e.substring(i + 6)))); } catch (ActivityNotFoundException x) { js("error", "No hay una app de mensajes en este equipo"); }
                return true;
            }
            if (r.isForMainFrame() && ("https".equals(s) || "tel".equals(s) || "geo".equals(s) || "mailto".equals(s))) // tel abre el marcador, no llama; mailto abre el borrador, no envía
                try { startActivity(new Intent("tel".equals(s) ? Intent.ACTION_DIAL : "mailto".equals(s) ? Intent.ACTION_SENDTO : Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { js("error", "No hay una app para abrir ese enlace"); }
            return true;
        }
        @Override public void onPageFinished(WebView v, String url) { lista = true; root.requestApplyInsets(); }
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { Registro.pantalla(getApplicationContext(), d); root.removeView(v); v.destroy(); web = null; if (abierta) crearWeb(); return true; }
    }

    /** Sirve los archivos de la app, para la pantalla visible y para la oculta. */
    static class Paginas extends WebViewClient {
        private final Context c;
        Paginas(Context c) { this.c = c; }
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String p = u.getPath() == null ? "" : u.getPath().substring(1);
            Map<String, String> h = new HashMap<>();
            h.put("Cache-Control", "no-store"); h.put("X-Content-Type-Options", "nosniff");
            try {
                if (p.contains("..")) throw new IOException(p);
                return new WebResourceResponse(mime(p), p.matches(".*\\.(html|js|css)") ? "utf-8" : null, 200, "OK", h, c.getAssets().open("www/" + p));
            } catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0])); }
        }
    }

    private static String mime(String p) {
        switch (p.substring(p.lastIndexOf('.') + 1)) {
            case "html": return "text/html"; case "js": return "text/javascript"; case "css": return "text/css";
            case "woff2": return "font/woff2"; case "jpg": return "image/jpeg"; case "png": return "image/png"; default: return "application/octet-stream";
        }
    }

    // ---------- clave guardada, cifrada con el almacén seguro ----------
    private static SecretKey llave() throws Exception {
        KeyStore k = KeyStore.getInstance("AndroidKeyStore"); k.load(null);
        if (k.containsAlias("partes")) return (SecretKey) k.getKey("partes", null);
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder("partes", KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return g.generateKey();
    }
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("guardado", MODE_PRIVATE); }


    /** Lo que la página puede pedir siempre, también sin pantalla. */
    static class Puente {
        private final Context c;
        Puente(Context c) { this.c = c; }
        @JavascriptInterface public boolean prueba() { return BuildConfig.DEBUG; }
        /** Si el equipo puede mandar mensajes de texto: una tableta sin chip no puede. */
        @JavascriptInterface public boolean telefono() { android.telephony.TelephonyManager t = c.getSystemService(android.telephony.TelephonyManager.class); return c.getPackageManager().hasSystemFeature(android.content.pm.PackageManager.FEATURE_TELEPHONY) && t != null && t.getPhoneType() != android.telephony.TelephonyManager.PHONE_TYPE_NONE; }
        @JavascriptInterface public String version() { return BuildConfig.VERSION_NAME; }
        @JavascriptInterface public String equipo() { return Build.MANUFACTURER + " " + Build.MODEL; }
        /** Lo que Android anotó con la app cerrada o trabada. Se entrega una sola vez. */
        @JavascriptInterface public String sucesos() { return Registro.sacar(c); }
        @JavascriptInterface public String leer(String k) {
            String s = prefs(c).getString(k, null); if (s == null) return null;
            try { byte[] b = Base64.decode(s, Base64.NO_WRAP); Cipher q = Cipher.getInstance("AES/GCM/NoPadding"); q.init(Cipher.DECRYPT_MODE, llave(), new GCMParameterSpec(128, b, 0, 12)); return new String(q.doFinal(b, 12, b.length - 12), StandardCharsets.UTF_8); }
            catch (Exception e) { Log.e(TAG, "leer", e); return null; }
        }
        @JavascriptInterface public void guardar(String k, String v) {
            if (v == null) { prefs(c).edit().remove(k).commit(); return; }
            try { Cipher q = Cipher.getInstance("AES/GCM/NoPadding"); q.init(Cipher.ENCRYPT_MODE, llave()); byte[] z = q.doFinal(v.getBytes(StandardCharsets.UTF_8)), n = q.getIV(), r = new byte[12 + z.length]; System.arraycopy(n, 0, r, 0, 12); System.arraycopy(z, 0, r, 12, z.length); prefs(c).edit().putString(k, Base64.encodeToString(r, Base64.NO_WRAP)).commit(); }
            catch (Exception e) { Log.e(TAG, "guardar", e); }
        }
        @JavascriptInterface public void servicio(boolean si) { c.getMainExecutor().execute(() -> { if (!si) { Lectura.terminar(c); return; } Lectura.iniciar(c); MainActivity a = current; if (a != null) a.permisoNotificaciones(); }); }
        @JavascriptInterface public void estado(String tipo, String texto) { Lectura.estado(c, tipo, texto); }
        @JavascriptInterface public void alerta(String titulo, String texto) { Lectura.alerta(c, titulo, texto); }
        /** Dónde va la copia automática: el nombre que muestra el sistema, o null si no se eligió. */
        @JavascriptInterface public String copiaDonde() { return prefs(c).getString("copiaNombre", null); }
        @JavascriptInterface public boolean copiaGuardar(String b64) {
            String u = prefs(c).getString("copiaUri", null); if (u == null) return false;
            byte[] b = Base64.decode(b64, Base64.DEFAULT); if (b.length < 40) return false;
            try (OutputStream o = c.getContentResolver().openOutputStream(Uri.parse(u), "wt")) { o.write(b); return true; }
            catch (Exception e) { Log.w(TAG, "copia automática: " + e); return false; }
        }
        /** Parte urgente de un delito. Si es grave suena fuerte y se repite hasta que lo vean. */
        @JavascriptInterface public void pu(String id, String titulo, String texto, boolean grave) { AvisoPU.poner(c, id, titulo, texto, grave); }
        @JavascriptInterface public void puVisto(String id) { AvisoPU.visto(c, id); }
        @JavascriptInterface public String puPend() { return AvisoPU.pendientes(c); }
        @JavascriptInterface public void resumen(String titulo, String texto) { Lectura.resumen(c, titulo, texto); }
        @JavascriptInterface public int minutos() { return Lectura.minutos(c); }
        @JavascriptInterface public void ponerMinutos(int m) { c.getMainExecutor().execute(() -> Lectura.minutos(c, m)); }
        @JavascriptInterface public boolean bateriaLibre() { return c.getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(c.getPackageName()); }
        @JavascriptInterface public boolean notificaciones() { return c.getSystemService(android.app.NotificationManager.class).areNotificationsEnabled(); }
    }

    /** Lo que necesita la pantalla abierta. */
    private class Pantalla {
        @JavascriptInterface public void copiaElegir(String nombre) { runOnUiThread(() -> { try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, nombre), COPIA); } catch (ActivityNotFoundException e) { js("nota", "Este celular no permite elegir un lugar."); } }); }
        @JavascriptInterface public void copiaQuitar() { prefs(getApplicationContext()).edit().remove("copiaUri").remove("copiaNombre").commit(); }
        @JavascriptInterface public void minimizar() { runOnUiThread(() -> moveTaskToBack(true)); }
        @JavascriptInterface public void salir() { runOnUiThread(() -> Lectura.salir(getApplicationContext())); }
        @JavascriptInterface public void pedirBateria() { runOnUiThread(() -> { try { startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))); } catch (ActivityNotFoundException e) { startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); } }); }
        @JavascriptInterface public void ajustesNotificaciones() { runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()))); }
        @JavascriptInterface public void pedirCamara() { runOnUiThread(() -> { if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) camara(true); else requestPermissions(new String[] { Manifest.permission.CAMERA }, CAMARA); }); }
        @JavascriptInterface public void copiar(String t) { runOnUiThread(() -> getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("SIPRE Gestión", t))); }
        /** La sección que pidió abrir la notificación, una sola vez. */
        @JavascriptInterface public String destino() { String d = destino; destino = null; return d; }
        /** La copia recibida, una sola vez. */
        @JavascriptInterface public String entrada() {
            File f = MainActivity.this.entrada(); if (!f.exists()) return null;
            try (InputStream in = new java.io.FileInputStream(f)) { byte[] b = new byte[(int) f.length()]; new java.io.DataInputStream(in).readFully(b); return Base64.encodeToString(b, Base64.NO_WRAP); }
            catch (Exception e) { Log.e(TAG, "entrada", e); return null; } finally { f.delete(); }
        }
        @JavascriptInterface public void compartirTexto(String t) { runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t), "Enviar"))); }
        @JavascriptInterface public boolean compartir(String nombre, String mime, String b64) { return sacar(nombre, mime, b64, false); }
        /** Abre el archivo con la app que tenga el celular; si no hay ninguna, ofrece guardarlo o enviarlo. */
        @JavascriptInterface public boolean abrir(String nombre, String mime, String b64) { return sacar(nombre, mime, b64, true); }
        private boolean sacar(String nombre, String mime, String b64, boolean ver) {
            try {
                File d = new File(getCacheDir(), "salida"); d.mkdirs(); borrar(d);
                File f = new File(d, nombre.replaceAll("[^\\p{L}\\p{N}._-]", "_"));
                try (OutputStream o = new FileOutputStream(f)) { o.write(Base64.decode(b64, Base64.DEFAULT)); }
                Uri u = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".archivos", f);
                Intent i = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); i.setClipData(ClipData.newRawUri("", u));
                runOnUiThread(() -> {
                    if (ver) try { startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)); return; } catch (ActivityNotFoundException e) { js("nota", "No hay una app para ver este archivo. Se puede guardar o enviar."); }
                    startActivity(Intent.createChooser(i, "Guardar o enviar"));
                }); return true;
            } catch (Exception e) { Log.e(TAG, "compartir", e); return false; }
        }
        /** Leyes en sitios oficiales y noticias: se bajan acá porque esas páginas no dejan leerlas desde la pantalla. Ninguna otra dirección. */
        @JavascriptInterface public void web(int id, String url) { new Thread(() -> { Bajada x = null; try { x = bajar(new URL(url), false, 4_000_000); } catch (Exception e) { Log.w(TAG, "web: " + e.getMessage()); } responder(id, x); }).start(); }
        /** La foto de una noticia: la dirección puede ser la imagen o la nota, que dice cuál es la suya. */
        @JavascriptInterface public void foto(int id, String url) {
            new Thread(() -> {
                Bajada r = null;
                try {
                    URL u = new URL(url);
                    for (int i = 0; i < 2; i++) {
                        Bajada x = bajar(u, true, 6_000_000);
                        if (x.tipo.startsWith("image/") && !x.tipo.contains("svg")) { r = x; break; }
                        java.util.regex.Matcher m = META_FOTO.matcher(new String(x.b, 0, Math.min(x.b.length, 600_000), StandardCharsets.UTF_8)); if (!m.find()) break;
                        java.util.regex.Matcher k = META_CONT.matcher(m.group()); if (!k.find()) break;
                        u = new URL(x.u, android.text.Html.fromHtml(k.group(2).trim(), 0).toString().replace(" ", "%20").replaceFirst("^http://", "https://"));
                    }
                } catch (Exception e) { Log.w(TAG, "foto: " + e.getMessage()); }
                responder(id, r);
            }).start();
        }
        private void responder(int id, Bajada x) { String js = "window.__web&&__web(" + id + "," + JSONObject.quote(x == null ? "" : Base64.encodeToString(x.b, Base64.NO_WRAP)) + "," + JSONObject.quote(x == null ? "" : x.tipo) + ")"; runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); }); }
        @JavascriptInterface public void despierto(boolean si) { runOnUiThread(() -> { if (web != null) web.setKeepScreenOn(si); }); }
        @JavascriptInterface public void barras(String color, boolean noche) { runOnUiThread(() -> { oscuro = noche; if (abierta) MainActivity.this.barras(noche); }); }
        /** 2: se actualiza sin preguntar. 1: Android pide confirmar. 0: falta el permiso para instalar. */
        @JavascriptInterface public int callada() {
            if (!getPackageManager().canRequestPackageInstalls()) return 0;
            if (Build.VERSION.SDK_INT < 31) return 1;
            try { return getPackageName().equals(getPackageManager().getInstallSourceInfo(getPackageName()).getInstallingPackageName()) ? 2 : 1; } catch (PackageManager.NameNotFoundException e) { return 1; }
        }
        @JavascriptInterface public void instalar(String url) {
            if (!url.toLowerCase().startsWith(VERSIONES)) { js("error", "Dirección no válida"); return; }
            if (!getPackageManager().canRequestPackageInstalls()) { porInstalar = url; runOnUiThread(() -> startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())), ORIGENES)); return; }
            io.execute(() -> actualizar(url));
        }
    }

    private void permisoNotificaciones() {
        if (Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED || getPreferences(MODE_PRIVATE).getBoolean("pidioNotas", false)) return;
        getPreferences(MODE_PRIVATE).edit().putBoolean("pidioNotas", true).apply();
        requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, NOTIFICACIONES);
    }
    private void camara(boolean si) { if (web != null) web.evaluateJavascript("window.__camara&&__camara(" + si + ")", null); }
    @Override public void onRequestPermissionsResult(int q, String[] p, int[] r) { if (q == CAMARA) camara(r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED); }

    // ---------- actualización: Android solo la acepta si está firmada con la misma clave ----------
    private final java.util.concurrent.atomic.AtomicBoolean instalando = new java.util.concurrent.atomic.AtomicBoolean();
    void terminoInstalar() { instalando.set(false); }
    private void actualizar(String url) {
        if (!instalando.compareAndSet(false, true)) return;
        PackageInstaller pi = getPackageManager().getPackageInstaller(); int sid = -1;
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(15000); c.setReadTimeout(30000); c.setInstanceFollowRedirects(true);
            if (c.getResponseCode() != 200) throw new IOException("respuesta " + c.getResponseCode());
            long total = c.getContentLengthLong(), n = 0; int ult = -1;
            PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            sp.setAppPackageName(getPackageName());
            if (Build.VERSION.SDK_INT >= 31) sp.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            sid = pi.createSession(sp);
            try (PackageInstaller.Session s = pi.openSession(sid)) {
                try (InputStream in = c.getInputStream(); OutputStream o = s.openWrite("partes", 0, total > 0 ? total : -1)) {
                    byte[] b = new byte[1 << 16]; int k;
                    while ((k = in.read(b)) > 0) { o.write(b, 0, k); n += k; int q = total > 0 ? (int) (n * 100 / total) : 0; if (q != ult) { ult = q; js("pct", String.valueOf(q)); } }
                    s.fsync(o);
                }
                js("inst", "");
                Lectura.reabrir(this, hasWindowFocus());
                PendingIntent p = PendingIntent.getBroadcast(this, sid, new Intent(this, InstallReceiver.class), PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0));
                s.commit(p.getIntentSender());
            }
        } catch (Exception e) {
            Log.e(TAG, "actualizar", e);
            if (sid >= 0) try { pi.abandonSession(sid); } catch (Exception ignored) { }
            instalando.set(false);
            js("error", "Falló la descarga. Revisá la conexión.");
        }
    }

    @Override protected void onActivityResult(int q, int r, Intent d) {
        super.onActivityResult(q, r, d);
        if (q == ORIGENES) { String u = porInstalar; porInstalar = null; if (u == null) return; if (getPackageManager().canRequestPackageInstalls()) io.execute(() -> actualizar(u)); else js("error", "Para actualizar hay que permitir la instalación."); }
        else if (q == COPIA) {
            Uri u = r == RESULT_OK && d != null ? d.getData() : null; if (u == null) return;
            try { getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_WRITE_URI_PERMISSION | (d.getFlags() & Intent.FLAG_GRANT_READ_URI_PERMISSION)); } catch (SecurityException e) { js("nota", "Ese lugar no permite guardar en forma automática. Elegir otro."); return; }
            String h = String.valueOf(u.getAuthority()), n = h.contains("docs.storage") ? "Google Drive" : h.contains("skydrive") ? "OneDrive" : "este celular";
            prefs(getApplicationContext()).edit().putString("copiaUri", u.toString()).putString("copiaNombre", n).commit();
            if (web != null) web.evaluateJavascript("window.__copia&&__copia()", null);
        }
        else if (q == ARCHIVO && elegir != null) {
            Uri[] l = null;
            if (r == RESULT_OK && d != null) { ClipData c = d.getClipData(); if (c != null) { l = new Uri[c.getItemCount()]; for (int i = 0; i < l.length; i++) l[i] = c.getItemAt(i).getUri(); } else if (d.getData() != null) l = new Uri[] { d.getData() }; }
            elegir.onReceiveValue(l); elegir = null;
        }
    }
}
