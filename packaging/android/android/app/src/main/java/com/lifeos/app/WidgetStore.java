package com.lifeos.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * The day's summary (the "widget snapshot") that the app hands over, kept in this app's private storage so the
 * home-screen widgets can draw it without opening the app. It is plain display text built by Life OS on the phone;
 * it is never sent anywhere.
 */
final class WidgetStore {
    private static final String PREFS = "lifeos_widget";
    private static final String KEY = "snapshot";

    private WidgetStore() {}

    static void save(Context ctx, String json) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).apply();
    }

    /** The saved snapshot, or null when the app has not published one yet (or it is unreadable). */
    static JSONObject read(Context ctx) {
        String s = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null);
        if (s == null) return null;
        try {
            return new JSONObject(s);
        } catch (JSONException e) {
            return null;
        }
    }

    /** Redraw every Life OS widget that is on a home screen. */
    static void refresh(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] today = mgr.getAppWidgetIds(new ComponentName(ctx, TodayWidgetProvider.class));
        if (today.length > 0) mgr.updateAppWidget(today, TodayWidgetProvider.build(ctx));
        int[] quick = mgr.getAppWidgetIds(new ComponentName(ctx, QuickAddWidgetProvider.class));
        if (quick.length > 0) mgr.updateAppWidget(quick, QuickAddWidgetProvider.build(ctx));
        ListWidgetProvider[] lists = { new RemindersWidgetProvider(), new HabitsWidgetProvider(), new AgendaWidgetProvider(), new MoneyWidgetProvider() };
        for (ListWidgetProvider p : lists) {
            int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, p.getClass()));
            if (ids.length > 0) mgr.updateAppWidget(ids, p.build(ctx));
        }
    }
}
