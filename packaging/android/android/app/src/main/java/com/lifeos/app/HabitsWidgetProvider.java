package com.lifeos.app;

import org.json.JSONArray;
import org.json.JSONObject;

/** Today's habits with a tick for the ones already done. */
public class HabitsWidgetProvider extends ListWidgetProvider {
    @Override String title() { return "Habits"; }
    @Override String openRoute() { return "#/habits"; }
    @Override String addRoute() { return null; }
    @Override int requestBase() { return 20; }
    @Override String emptyHint() { return "No habits due today."; }

    @Override
    void fill(JSONObject snap, Content c) {
        JSONObject h = snap.optJSONObject("habits");
        if (h != null) c.sub = h.optInt("done") + " of " + h.optInt("total") + " done today";
        JSONArray list = array(snap, "habitList");
        for (int i = 0; i < list.length(); i++) {
            JSONObject x = list.optJSONObject(i);
            if (x == null) continue;
            c.lines.add((x.optBoolean("done", false) ? "✓ " : "○ ") + x.optString("name", ""));
        }
    }
}
