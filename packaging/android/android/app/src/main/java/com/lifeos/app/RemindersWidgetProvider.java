package com.lifeos.app;

import org.json.JSONArray;
import org.json.JSONObject;

/** The next reminders, soonest first, each with its time up front, and a "+" to add one. */
public class RemindersWidgetProvider extends ListWidgetProvider {
    @Override String title() { return "REMINDERS"; }
    @Override String openRoute() { return "#/reminders"; }
    @Override String addRoute() { return "#/do/add-reminder"; }
    @Override int requestBase() { return 10; }
    @Override String emptyHint() { return "Nothing waiting. Tap + to add one."; }

    /** "Today, 3:07 PM" becomes "3:07 PM" and "Tomorrow, 9:00 AM" becomes "Tmrw 9:00 AM". */
    static String shorten(String when) {
        if (when.startsWith("Today, ")) return when.substring(7);
        if (when.startsWith("Tomorrow, ")) return "Tmrw " + when.substring(10);
        if (when.startsWith("Yesterday, ")) return "Yest " + when.substring(11);
        return when;
    }

    @Override
    void fill(JSONObject snap, Content c) {
        int open = snap.optInt("remindersOpen", 0);
        c.head = open > 0 ? open + (open == 1 ? " reminder" : " reminders") : "All clear";
        JSONArray list = array(snap, "reminders");
        JSONObject first = list.length() > 0 ? list.optJSONObject(0) : null;
        c.sub = first == null ? "nothing waiting" : "next: " + shorten(first.optString("when", ""));
        for (int i = 0; i < list.length(); i++) {
            JSONObject r = list.optJSONObject(i);
            if (r == null) continue;
            c.rows.add(new Row(shorten(r.optString("when", "")), r.optString("title", ""), r.optBoolean("late", false) ? LATE : NORMAL));
        }
    }
}
