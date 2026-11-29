package com.lifeos.app;

import org.json.JSONArray;
import org.json.JSONObject;

/** The next events from the calendar, across the coming days. */
public class AgendaWidgetProvider extends ListWidgetProvider {
    @Override String title() { return "Agenda"; }
    @Override String openRoute() { return "#/calendar"; }
    @Override String addRoute() { return null; }
    @Override int requestBase() { return 30; }
    @Override String emptyHint() { return "Nothing coming up."; }

    @Override
    void fill(JSONObject snap, Content c) {
        JSONArray list = array(snap, "agenda");
        c.sub = list.length() == 0 ? "Clear for now" : "Coming up";
        for (int i = 0; i < list.length(); i++) {
            JSONObject e = list.optJSONObject(i);
            if (e == null) continue;
            c.lines.add(e.optString("day", "") + " · " + e.optString("at", "") + "  " + e.optString("title", ""));
        }
    }
}
