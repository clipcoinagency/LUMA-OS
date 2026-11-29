package com.lifeos.app;

import org.json.JSONArray;
import org.json.JSONObject;

/** What is safe to spend today, and the next bills due. Empty (with a hint) when the Finance area is off. */
public class MoneyWidgetProvider extends ListWidgetProvider {
    @Override String title() { return "Money"; }
    @Override String openRoute() { return "#/finance"; }
    @Override String addRoute() { return null; }
    @Override int requestBase() { return 40; }
    @Override String emptyHint() { return "No bills coming up."; }

    @Override
    void fill(JSONObject snap, Content c) {
        JSONObject m = snap.optJSONObject("money");
        if (m == null) {
            c.sub = "Finance is off";
            c.lines.add("Turn on Finance in Life OS to see this.");
            return;
        }
        String safe = m.optString("safe", "");
        c.sub = safe.isEmpty() || "null".equals(safe) ? "Bills coming up" : safe;
        JSONArray bills = array(m, "bills");
        for (int i = 0; i < bills.length(); i++) {
            JSONObject b = bills.optJSONObject(i);
            if (b == null) continue;
            c.lines.add("• " + b.optString("name", "") + " · " + b.optString("due", "") + " · " + b.optString("amount", ""));
        }
    }
}
