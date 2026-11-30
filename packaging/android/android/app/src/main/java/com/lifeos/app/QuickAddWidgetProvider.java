package com.lifeos.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

/** A small one-tap "Add a task" widget that also shows how many tasks are still open today, with a Focus button. */
public class QuickAddWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        mgr.updateAppWidget(ids, build(ctx));
    }

    static void refreshAll(Context ctx, AppWidgetManager mgr) {
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, QuickAddWidgetProvider.class));
        if (ids.length > 0) mgr.updateAppWidget(ids, build(ctx));
    }

    static RemoteViews build(Context ctx) {
        JSONObject snap = WidgetStore.read(ctx);
        Palette p = Palette.from(ctx, snap);
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_quick);
        ListWidgetProvider.chrome(v, p, R.id.q_bg, R.id.q_ring, R.id.q_glow);
        v.setOnClickPendingIntent(R.id.q_root, ListWidgetProvider.open(ctx, "#/do/add-task", 3));
        v.setOnClickPendingIntent(R.id.q_focuswrap, ListWidgetProvider.open(ctx, "#/do/focus", 4));

        v.setInt(R.id.q_addbg, "setColorFilter", p.accent);
        v.setTextColor(R.id.q_plus, p.onAccent);
        v.setTextColor(R.id.q_title, p.text);
        v.setTextColor(R.id.q_count, p.accent);
        v.setInt(R.id.q_focusbg, "setColorFilter", p.accent);
        v.setInt(R.id.q_focusbg, "setImageAlpha", 48);
        v.setTextColor(R.id.q_focus, p.accent);

        String line = "TAP TO ADD";
        if (snap != null) {
            JSONObject c = snap.optJSONObject("counts");
            if (c != null) {
                int open = c.optInt("open"), done = c.optInt("done");
                line = ListWidgetProvider.blocks(done, open + done);
                line = line.isEmpty() ? "ALL CLEAR" : line + "  " + open + " LEFT";
            }
        }
        v.setTextViewText(R.id.q_count, line);
        v.setViewVisibility(R.id.q_count, View.VISIBLE);
        return v;
    }
}
