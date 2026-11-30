package com.lifeos.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Paint;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * A home-screen widget drawn like the app: a glass card with a glowing ring and a pool of light, a mono label, a big
 * headline, a progress meter and rows with a coloured lead. Today, Reminders, Habits, Agenda and Money all use it.
 *
 * Colours come from the app's current theme (Palette) so the widgets follow Soft / Dark / Paper / Nebula, and how much is
 * shown follows how tall the widget is: a small widget keeps just the rows, a taller one adds the headline and meter.
 */
abstract class ListWidgetProvider extends AppWidgetProvider {
    static final int NORMAL = 0, ACCENT = 1, LATE = 2, MUTED = 3, DONE = 4;

    private static final int[] ROWS = { R.id.w_r1, R.id.w_r2, R.id.w_r3, R.id.w_r4, R.id.w_r5, R.id.w_r6 };
    private static final int[] LEADS = { R.id.w_a1, R.id.w_a2, R.id.w_a3, R.id.w_a4, R.id.w_a5, R.id.w_a6 };
    private static final int[] TEXTS = { R.id.w_b1, R.id.w_b2, R.id.w_b3, R.id.w_b4, R.id.w_b5, R.id.w_b6 };
    private static final long STALE_MS = 12L * 60L * 60L * 1000L;

    /** One line: a coloured lead (a time, a tick, a due date) and the text. */
    static final class Row {
        final String lead;
        final String text;
        final int tone;

        Row(String lead, String text, int tone) {
            this.lead = lead == null ? "" : lead;
            this.text = text == null ? "" : text;
            this.tone = tone;
        }
    }

    /** What a subclass fills in from the snapshot. */
    static final class Content {
        String head = "";
        String sub = "";
        String meter = "";
        String foot = "";
        final List<Row> rows = new ArrayList<>();
    }

    abstract String title();
    abstract String openRoute();
    /** Where the "+" button goes, or null for no button. */
    abstract String addRoute();
    /** A number unique to this widget type, so its taps stay separate from the others. */
    abstract int requestBase();
    abstract void fill(JSONObject snap, Content c);
    abstract String emptyHint();

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, build(ctx, heightOf(mgr.getAppWidgetOptions(id))));
    }

    @Override
    public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager mgr, int id, Bundle options) {
        mgr.updateAppWidget(id, build(ctx, heightOf(options)));
    }

    /** Redraw every placed widget of this type (each at its own size). */
    void refreshAll(Context ctx, AppWidgetManager mgr) {
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, getClass()));
        for (int id : ids) mgr.updateAppWidget(id, build(ctx, heightOf(mgr.getAppWidgetOptions(id))));
    }

    static int heightOf(Bundle options) {
        return options == null ? 180 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 180);
    }

    /** A tap that opens Life OS on a route (for example "#/do/add-task"). */
    static PendingIntent open(Context ctx, String route, int requestCode) {
        Intent i = new Intent(ctx, MainActivity.class);
        i.setAction(Intent.ACTION_VIEW);
        i.setData(Uri.parse("lifeos://widget/" + requestCode));   // makes each PendingIntent distinct
        i.putExtra("route", route);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, requestCode, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static boolean isStale(JSONObject snap) {
        try {
            java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", java.util.Locale.US);
            f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
            String at = snap.optString("updatedAt", "");
            if (at.length() < 19) return true;
            java.util.Date d = f.parse(at.substring(0, 19));
            return d == null || System.currentTimeMillis() - d.getTime() > STALE_MS;
        } catch (Exception e) {
            return true;
        }
    }

    /** The card, its glowing ring and the pool of light, all painted in the theme's colours. */
    static void chrome(RemoteViews v, Palette p, int bg, int ring, int glow) {
        v.setImageViewResource(bg, p.square ? R.drawable.widget_bg_sq : R.drawable.widget_bg);
        v.setInt(bg, "setColorFilter", p.surface);
        v.setImageViewResource(ring, p.square ? R.drawable.widget_ring_sq : R.drawable.widget_ring);
        v.setInt(ring, "setColorFilter", p.line);
        v.setInt(glow, "setColorFilter", p.accent);
        v.setInt(glow, "setImageAlpha", 64);
    }

    /** ten blocks, filled in proportion: done 3 of 6 gives five of ten. */
    static String blocks(int done, int total) {
        if (total <= 0) return "";
        int n = Math.max(0, Math.min(10, Math.round(10f * done / total)));
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 10; i++) sb.append(i < n ? "▰" : "▱");
        return sb.toString();
    }

    static JSONArray array(JSONObject o, String key) {
        JSONArray a = o.optJSONArray(key);
        return a == null ? new JSONArray() : a;
    }

    RemoteViews build(Context ctx, int heightDp) {
        JSONObject snap = WidgetStore.read(ctx);
        Palette p = Palette.from(ctx, snap);
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_list);
        chrome(v, p, R.id.w_bg, R.id.w_ring, R.id.w_glow);
        v.setOnClickPendingIntent(R.id.w_l_root, open(ctx, openRoute(), requestBase()));

        v.setTextViewText(R.id.w_l_title, title());
        v.setTextColor(R.id.w_l_title, p.text2);
        v.setInt(R.id.w_l_bar, "setColorFilter", p.accent);
        v.setInt(R.id.w_l_div, "setColorFilter", p.line);
        String add = addRoute();
        if (add == null) {
            v.setViewVisibility(R.id.w_l_addwrap, View.GONE);
        } else {
            v.setViewVisibility(R.id.w_l_addwrap, View.VISIBLE);
            v.setInt(R.id.w_l_addbg, "setColorFilter", p.accent);
            v.setTextColor(R.id.w_l_add, p.onAccent);
            v.setOnClickPendingIntent(R.id.w_l_addwrap, open(ctx, add, requestBase() + 1));
        }

        Content c = new Content();
        if (snap == null) {
            c.head = "Open Life OS";
            c.sub = "to set this widget up";
            c.rows.add(new Row("", "Open Life OS once to set this up.", MUTED));
        } else {
            fill(snap, c);
            if (c.rows.isEmpty()) c.rows.add(new Row("", emptyHint(), MUTED));
            if (isStale(snap)) c.foot = (c.foot.isEmpty() ? "" : c.foot + " · ") + "Open Life OS to refresh";
        }

        // how much fits: a small widget keeps just the rows, a taller one adds the headline, and the tallest the meter and footer
        int tier = heightDp >= 220 ? 2 : (heightDp >= 140 ? 1 : 0);
        int overhead = tier == 2 ? 165 : (tier == 1 ? 124 : 80);
        int maxRows = Math.max(1, Math.min(6, (heightDp - overhead) / 25));

        show(v, R.id.w_l_head, tier >= 1 ? c.head : "", p.text);
        show(v, R.id.w_l_sub, tier >= 1 ? c.sub : "", p.accent);
        show(v, R.id.w_l_meter, tier >= 2 ? c.meter : "", p.accent);
        show(v, R.id.w_l_foot, tier >= 2 ? c.foot : "", p.text2);
        v.setViewVisibility(R.id.w_l_div, c.rows.isEmpty() ? View.GONE : View.VISIBLE);

        for (int i = 0; i < ROWS.length; i++) {
            if (i >= maxRows || i >= c.rows.size()) {
                v.setViewVisibility(ROWS[i], View.GONE);
                continue;
            }
            Row r = c.rows.get(i);
            v.setViewVisibility(ROWS[i], View.VISIBLE);
            if (r.lead.isEmpty()) {
                v.setViewVisibility(LEADS[i], View.GONE);
            } else {
                v.setViewVisibility(LEADS[i], View.VISIBLE);
                v.setTextViewText(LEADS[i], r.lead);
                v.setTextColor(LEADS[i], r.tone == LATE ? p.danger : (r.tone == MUTED || r.tone == DONE ? p.text2 : p.accent));
            }
            v.setTextViewText(TEXTS[i], r.text);
            v.setTextColor(TEXTS[i], r.tone == MUTED || r.tone == DONE ? p.text2 : p.text);
            v.setInt(TEXTS[i], "setPaintFlags", r.tone == DONE ? (Paint.STRIKE_THRU_TEXT_FLAG | Paint.ANTI_ALIAS_FLAG) : Paint.ANTI_ALIAS_FLAG);
        }
        return v;
    }

    private static void show(RemoteViews v, int id, String text, int colour) {
        if (text == null || text.isEmpty()) {
            v.setViewVisibility(id, View.GONE);
            return;
        }
        v.setViewVisibility(id, View.VISIBLE);
        v.setTextViewText(id, text);
        v.setTextColor(id, colour);
    }
}
