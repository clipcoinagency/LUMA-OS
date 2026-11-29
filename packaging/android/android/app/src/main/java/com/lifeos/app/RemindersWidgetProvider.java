package com.lifeos.app;

import org.json.JSONArray;
import org.json.JSONObject;

/** The next reminders, soonest first, with a "+" to add one. */
public class RemindersWidgetProvider extends ListWidgetProvider {
    @Override String title() { return "Reminders"; }
    @Override String openRoute() { return "#/reminders"; }
    @Override String addRoute() { return "#/do/add-reminder"; }
    @Override int requestBase() { return 10; }
    @Override String emptyHint() { return "Nothing waiting. Tap + to add a reminder."; }

    @Override
    void fill(JSONObject snap, Content c) {
        int open = snap.optInt("remindersOpen", 0);
        c.sub = open > 0 ? open + (open == 1 ? " reminder waiting" : " reminders waiting") : "All clear";
        JSONArray list = array(snap, "reminders");
        for (int i = 0; i < list.length(); i++) {
            JSONObject r = list.optJSONObject(i);
            if (r == null) continue;
            String mark = r.optBoolean("late", false) ? "⚠ " : "• ";
            c.lines.add(mark + r.optString("when", "") + "  " + r.optString("title", ""));
        }
    }
}
