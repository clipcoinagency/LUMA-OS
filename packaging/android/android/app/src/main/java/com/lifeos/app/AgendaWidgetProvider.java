package com.lifeos.app;

import org.json.JSONArray;
import org.json.JSONObject;

/** The next events from the calendar across the coming days, each with its day and time up front. */
public class AgendaWidgetProvider extends ListWidgetProvider {
    @Override String title() { return "AGENDA"; }
    @Override String openRoute() { return "#/calendar"; }
    @Override String addRoute() { return null; }
    @Override int requestBase() { return 30; }
    @Override String emptyHint() { return "Nothing coming up."; }

    @Override
    void fill(JSONObject snap, Content c) {
        JSONArray list = array(snap, "agenda");
        int n = list.length();
        c.head = n == 0 ? "Clear for now" : n + (n == 1 ? " event coming up" : " events coming up");
        JSONObject first = n > 0 ? list.optJSONObject(0) : null;
        c.sub = first == null ? "enjoy the space" : "next: " + first.optString("day", "") + " · " + first.optString("at", "");
        for (int i = 0; i < n; i++) {
            JSONObject e = list.optJSONObject(i);
            if (e == null) continue;
            String day = e.optString("day", "");
            String at = e.optString("at", "");
            String when = "Today".equals(day) ? at : ("Tomorrow".equals(day) ? "Tmrw " + at : day + " " + at);
            c.rows.add(new Row(when, e.optString("title", ""), "Today".equals(day) ? ACCENT : NORMAL));
        }
    }
}
