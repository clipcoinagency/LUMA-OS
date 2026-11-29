package com.lifeos.app;

import android.content.Intent;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    // Set when a home-screen widget (or its buttons) opened the app; the web side asks for it with takeRoute().
    private static String pendingRoute = "";

    static synchronized String takePendingRoute() {
        String r = pendingRoute;
        pendingRoute = "";
        return r == null ? "" : r;
    }

    private static synchronized void setPendingRoute(String r) {
        pendingRoute = r == null ? "" : r;
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LifeOSWidgetPlugin.class);
        super.onCreate(savedInstanceState);
        grabRoute(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (grabRoute(intent) && getBridge() != null) {
            // already running: tell the page to pick the route up now
            getBridge().triggerWindowJSEvent("lifeosroute");
        }
    }

    private boolean grabRoute(Intent intent) {
        if (intent == null) return false;
        String route = intent.getStringExtra("route");
        if (route == null || route.isEmpty()) return false;
        setPendingRoute(route);
        intent.removeExtra("route");
        return true;
    }
}
