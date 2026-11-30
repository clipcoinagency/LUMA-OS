package com.lifeos.app;

import org.json.JSONArray;
import org.json.JSONObject;

/** The "Today" widget: what is next, a progress meter for the day, and the first tasks. */
public class TodayWidgetProvider extends ListWidgetProvider {
    @Override String title() { return "TODAY"; }
    @Override String openRoute() { return "#/dashboard"; }
    @Override String addRoute() { return "#/do/add-task"; }
    @Override int requestBase() { return 1; }
    @Override String emptyHint() { return "Nothing left on your list."; }

    @Override
    void fill(JSONObject snap, Content c) {
        JSONObject next = snap.optJSONObject("next");
        if (next != null) {
            c.head = next.optString("title", "");
            c.sub = next.optString("sub", "");
        }
        JSONObject counts = snap.optJSONObject("counts");
        if (counts != null) {
            int open = counts.optInt("open"), done = counts.optInt("done"), overdue = counts.optInt("overdue");
            int total = open + done;
            if (total > 0) c.meter = blocks(done, total) + "  " + done + "/" + total;
            StringBuilder f = new StringBuilder();
            if (overdue > 0) f.append(overdue).append(" overdue");
            JSONObject habits = snap.optJSONObject("habits");
            if (habits != null) { if (f.length() > 0) f.append(" · "); f.append("Habits ").append(habits.optInt("done")).append("/").append(habits.optInt("total")); }
            JSONObject focus = snap.optJSONObject("focus");
            if (focus != null && focus.optInt("minutes") > 0) { if (f.length() > 0) f.append(" · "); f.append("Focus ").append(focus.optInt("minutes")).append("m"); }
            c.foot = f.toString();
        }
        JSONArray tasks = array(snap, "tasks");
        for (int i = 0; i < tasks.length(); i++) {
            JSONObject t = tasks.optJSONObject(i);
            if (t == null) continue;
            boolean late = t.optBoolean("late", false);
            String when = t.optString("when", "");
            String lead = late ? "LATE" : when;
            int tone = late ? LATE : ("high".equals(t.optString("priority")) ? ACCENT : NORMAL);
            c.rows.add(new Row(lead.isEmpty() ? "•" : lead, t.optString("title", ""), tone));
        }
    }
}
