package com.lifeos.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

/** The "Today" home-screen widget: what is next, the first few tasks, and a button to add one. */
public class TodayWidgetProvider extends AppWidgetProvider {
    private static final int[] TASK_IDS = { R.id.w_task1, R.id.w_task2, R.id.w_task3, R.id.w_task4, R.id.w_task5 };
    private static final long STALE_MS = 12L * 60L * 60L * 1000L;

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        mgr.updateAppWidget(ids, build(ctx));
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

    static String summary(JSONObject snap) {
        JSONObject c = snap.optJSONObject("counts");
        if (c == null) return "";
        int open = c.optInt("open"), done = c.optInt("done"), overdue = c.optInt("overdue");
        StringBuilder sb = new StringBuilder(open > 0 ? open + " to do" : "All clear");
        if (done > 0) sb.append(" · ").append(done).append(" done");
        if (overdue > 0) sb.append(" · ").append(overdue).append(" overdue");
        return sb.toString();
    }

    static RemoteViews build(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_today);
        v.setOnClickPendingIntent(R.id.w_root, open(ctx, "#/dashboard", 1));
        v.setOnClickPendingIntent(R.id.w_add, open(ctx, "#/do/add-task", 2));

        JSONObject snap = WidgetStore.read(ctx);
        if (snap == null) {
            v.setTextViewText(R.id.w_eyebrow, "LIFE OS");
            v.setTextViewText(R.id.w_title, "Open Life OS once to set this up");
            v.setTextViewText(R.id.w_sub, "Your day will show here.");
            v.setTextViewText(R.id.w_summary, "");
            for (int id : TASK_IDS) v.setViewVisibility(id, View.GONE);
            v.setTextViewText(R.id.w_foot, "");
            return v;
        }
        JSONObject next = snap.optJSONObject("next");
        v.setTextViewText(R.id.w_eyebrow, next != null ? next.optString("eyebrow", "NEXT UP") : "NEXT UP");
        v.setTextViewText(R.id.w_title, next != null ? next.optString("title", "") : "");
        v.setTextViewText(R.id.w_sub, next != null ? next.optString("sub", "") : "");
        v.setTextViewText(R.id.w_summary, summary(snap));

        JSONArray tasks = snap.optJSONArray("tasks");
        for (int i = 0; i < TASK_IDS.length; i++) {
            JSONObject t = tasks != null ? tasks.optJSONObject(i) : null;
            if (t == null) {
                v.setViewVisibility(TASK_IDS[i], View.GONE);
                continue;
            }
            String when = t.optString("when", "");
            String mark = t.optBoolean("late", false) ? "⚠ " : "• ";
            v.setTextViewText(TASK_IDS[i], mark + (when.isEmpty() ? "" : when + "  ") + t.optString("title", ""));
            v.setViewVisibility(TASK_IDS[i], View.VISIBLE);
        }

        StringBuilder foot = new StringBuilder();
        JSONObject habits = snap.optJSONObject("habits");
        if (habits != null) foot.append("Habits ").append(habits.optInt("done")).append("/").append(habits.optInt("total"));
        JSONObject focus = snap.optJSONObject("focus");
        if (focus != null && focus.optInt("minutes") > 0) {
            if (foot.length() > 0) foot.append(" · ");
            foot.append("Focus ").append(focus.optInt("minutes")).append("m");
        }
        if (isStale(snap)) {
            if (foot.length() > 0) foot.append(" · ");
            foot.append("Open Life OS to refresh");
        }
        v.setTextViewText(R.id.w_foot, foot.toString());
        return v;
    }
}
