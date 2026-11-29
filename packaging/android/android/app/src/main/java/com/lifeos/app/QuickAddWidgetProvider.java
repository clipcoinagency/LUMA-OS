package com.lifeos.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;

import org.json.JSONObject;

/** A small one-tap "Add a task" widget that also shows how many tasks are still open today. */
public class QuickAddWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        mgr.updateAppWidget(ids, build(ctx));
    }

    static RemoteViews build(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_quick);
        v.setOnClickPendingIntent(R.id.q_root, TodayWidgetProvider.open(ctx, "#/do/add-task", 3));
        v.setOnClickPendingIntent(R.id.q_focus, TodayWidgetProvider.open(ctx, "#/do/focus", 4));
        JSONObject snap = WidgetStore.read(ctx);
        String line = "Tap to add";
        if (snap != null) {
            JSONObject c = snap.optJSONObject("counts");
            if (c != null) {
                int open = c.optInt("open");
                line = open > 0 ? open + " to do today" : "All clear today";
            }
        }
        v.setTextViewText(R.id.q_count, line);
        return v;
    }
}
