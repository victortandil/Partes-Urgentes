package com.victortandil.partesurgentes;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;

/** Recibe el resultado del instalador del sistema. */
public class InstallReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        MainActivity a = MainActivity.current;
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (ask != null && a != null) a.runOnUiThread(() -> a.startActivity(ask));
        } else if (st != PackageInstaller.STATUS_SUCCESS && a != null) {
            a.terminoInstalar(); Lectura.reabrir(c, false);
            String m = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            if (st == PackageInstaller.STATUS_FAILURE_ABORTED) a.js("cancel", "");
            else a.js("error", "No se pudo instalar" + (m == null ? "" : ": " + m));
        }
    }
}
