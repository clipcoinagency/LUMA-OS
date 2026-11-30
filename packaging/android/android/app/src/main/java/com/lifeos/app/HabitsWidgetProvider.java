package com.lifeos.app;

import org.json.JSONArray;
import org.json.JSONObject;

/** Today's habits: a tick for each one done (struck through), an open circle for the rest, and a progress meter. */
public class HabitsWidgetProvider extends ListWidgetProvider {
    @Override String title() { return "HABITS"; }
    @Override String openRoute() { return "#/habits"; }
    @Override String addRoute() { return null; }
    @Override int requestBase() { return 20; }
    @Override String emptyHint() { return "No habits due today."; }

    @Override
    void fill(JSONObject snap, Content c) {
        JSONObject h = snap.optJSONObject("habits");
        if (h != null) {
            int done = h.optInt("done"), total = h.optInt("total");
            c.head = done + " of " + total + " done";
            c.sub = done >= total && total > 0 ? "all done — nice" : (total - done) + " to go today";
            c.meter = blocks(done, total) + "  " + done + "/" + total;
        }
        JSONArray list = array(snap, "habitList");
        for (int i = 0; i < list.length(); i++) {
            JSONObject x = list.optJSONObject(i);
            if (x == null) continue;
            boolean done = x.optBoolean("done", false);
            c.rows.add(new Row(done ? "✓" : "○", x.optString("name", ""), done ? DONE : NORMAL));
        }
    }
}
