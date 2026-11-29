package com.lifeos.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * A home-screen widget that is a title, a one-line summary and up to six lines of text, drawn from the day's summary
 * (the "widget snapshot") the app saves on this phone. Reminders, Habits, Agenda and Money are all this shape.
 */
abstract class ListWidgetProvider extends AppWidgetProvider {
    private static final int[] LINES = { R.id.w_l1, R.id.w_l2, R.id.w_l3, R.id.w_l4, R.id.w_l5, R.id.w_l6 };

    /** What a subclass fills in from the snapshot. */
    static final class Content {
        String sub = "";
        final List<String> lines = new ArrayList<>();
        String foot = "";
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
        mgr.updateAppWidget(ids, build(ctx));
    }

    RemoteViews build(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_list);
        v.setTextViewText(R.id.w_l_title, title());
        v.setOnClickPendingIntent(R.id.w_l_root, TodayWidgetProvider.open(ctx, openRoute(), requestBase()));
        String add = addRoute();
        if (add == null) {
            v.setViewVisibility(R.id.w_l_add, View.GONE);
        } else {
            v.setViewVisibility(R.id.w_l_add, View.VISIBLE);
            v.setOnClickPendingIntent(R.id.w_l_add, TodayWidgetProvider.open(ctx, add, requestBase() + 1));
        }

        JSONObject snap = WidgetStore.read(ctx);
        Content c = new Content();
        if (snap == null) {
            c.sub = "Open Life OS once to set this up.";
        } else {
            fill(snap, c);
            if (c.lines.isEmpty()) c.lines.add(emptyHint());
            if (TodayWidgetProvider.isStale(snap)) c.foot = (c.foot.isEmpty() ? "" : c.foot + " · ") + "Open Life OS to refresh";
        }
        v.setTextViewText(R.id.w_l_sub, c.sub);
        for (int i = 0; i < LINES.length; i++) {
            if (i < c.lines.size()) {
                v.setTextViewText(LINES[i], c.lines.get(i));
                v.setViewVisibility(LINES[i], View.VISIBLE);
            } else {
                v.setViewVisibility(LINES[i], View.GONE);
            }
        }
        v.setTextViewText(R.id.w_l_foot, c.foot);
        return v;
    }

    static JSONArray array(JSONObject o, String key) {
        JSONArray a = o.optJSONArray(key);
        return a == null ? new JSONArray() : a;
    }
}
